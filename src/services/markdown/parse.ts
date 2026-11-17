import type { Node as MdAstNode, Nodes, Paragraph, Parent, RootContent, Root, Text } from 'mdast'
import { findAndReplace } from 'mdast-util-find-and-replace'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { mathFromMarkdown } from 'mdast-util-math'
import { gfm } from 'micromark-extension-gfm'
import { math } from 'micromark-extension-llm-math'
import type { Source } from '../chat/view.js'
import { needsDisplayMath, normalizeMathSource, punctuateDisplayMath } from './mathSource.js'
import { resolveEquationReferences } from './equationReferences.js'

/** 正文里的 [citation:N]，已换成对应来源 */
export interface CitationNode extends MdAstNode {
  type: 'citation'
  source: Source
}

declare module 'mdast' {
  interface RootContentMap {
    citation: CitationNode
  }

  interface PhrasingContentMap {
    citation: CitationNode
  }
}

const text = (value: string): Text => ({ type: 'text', value })
const mathSyntax = math({ singleDollarTextMath: true })
const noIndentedCode = { null: ['codeIndented'] }

function repairPunctuatedDisplays(input: string): string {
  if (!/(?:\$\$|\\\])[\t ]*[.,;，。；][\t ]*$/m.test(input)) {
    return input
  }
  const edits: { start: number; end: number; text: string }[] = []
  const collect = (node: Nodes) => {
    if ('children' in node) {
      node.children.forEach(collect)
    }
    if (node.type !== 'math') {
      return
    }
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (start === undefined || end === undefined) {
      return
    }
    const raw = input.slice(start, end)
    const dollar = /^\$\$[\t ]*(\r\n|\r|\n)/.exec(raw)
    const opener = dollar?.[0] ?? (raw.startsWith('\\[') ? '\\[' : '')
    if (!opener) {
      return
    }
    const content = raw.slice(opener.length)
    const closer = dollar
      ? /^([\t ]*\$\$)[\t ]*([.,;，。；])[\t ]*$/m.exec(content)
      : /(\\\])[\t ]*([.,;，。；])[\t ]*$/m.exec(content)
    if (!closer) {
      return
    }
    const body = punctuateDisplayMath(content.slice(0, closer.index), closer[2])
    edits.push({
      start: start + opener.length,
      end: start + opener.length + closer.index + closer[0].length,
      text: body + (dollar?.[1] ?? '') + closer[1],
    })
  }
  collect(
    fromMarkdown(input, {
      extensions: [{ disable: noIndentedCode }, mathSyntax],
      mdastExtensions: [mathFromMarkdown()],
    })
  )
  for (const { start, end, text } of edits.reverse()) {
    input = input.slice(0, start) + text + input.slice(end)
  }
  return input
}

function normalizeMathDelimiters(input: string): string {
  const pattern =
    /\\\\\(([^\n]*?)\\\\\)|\\\\\[([\s\S]*?)\\\\\]|^([\t ]*)(\\{1,2}begin\{((?:align|alignat|flalign|gather|multline|equation)\*?|aligned|alignedat|gathered|split|cases|[pbBvV]?matrix)\}[\s\S]*?\\{1,2}end\{\5\})[\t ]*$/gm
  if (!pattern.test(input)) {
    return input
  }
  const protectedRanges: { start: number; end: number }[] = []
  const protect = (node: Nodes) => {
    if (
      node.type === 'code' ||
      node.type === 'inlineCode' ||
      node.type === 'math' ||
      node.type === 'inlineMath'
    ) {
      const start = node.position?.start.offset
      const end = node.position?.end.offset
      if (start !== undefined && end !== undefined) {
        protectedRanges.push({ start, end })
      }
    } else if ('children' in node) {
      node.children.forEach(protect)
    }
  }
  protect(
    fromMarkdown(input, {
      extensions: [{ disable: noIndentedCode }, mathSyntax],
      mdastExtensions: [mathFromMarkdown()],
    })
  )
  return input.replace(
    pattern,
    (
      match: string,
      inline: string | undefined,
      block: string | undefined,
      indent: string | undefined,
      environment: string | undefined,
      _name: string,
      start: number
    ) => {
      if (
        protectedRanges.some((range) => range.start < start + match.length && range.end > start)
      ) {
        return match
      }
      if (environment !== undefined) {
        return `${indent}$$\n${indent}${environment}\n${indent}$$`
      }
      return inline !== undefined ? `\\(${inline}\\)` : `\\[${block}\\]`
    }
  )
}

function protectTableMath(input: string): { source: string; pipe?: string } {
  if (
    !input.includes('|') ||
    (!input.includes('$') && !input.includes('\\(') && !input.includes('\\['))
  ) {
    return { source: input }
  }
  const lines = input.split(/\r\n|\r|\n/).map((line) => line.replace(/^[\t >]*/, '').trim())
  const rows = new Set<number>()
  for (let index = 1; index < lines.length; index++) {
    const line = lines[index]
    if (!lines[index - 1].includes('|') || !line.includes('|')) {
      continue
    }
    const cells = line.replace(/^\||\|$/g, '').split('|')
    if (!cells.every((cell) => /^:?-+:?$/.test(cell.trim()))) {
      continue
    }
    rows.add(index)
    for (let body = index + 1; lines[body]?.includes('|'); body++) {
      rows.add(body + 1)
    }
  }
  if (!rows.size) {
    return { source: input }
  }

  // A single private-use character preserves the original source positions during parsing.
  let pipe = '\uE000'
  while (input.includes(pipe)) {
    if (pipe === '\uF8FF') {
      return { source: input }
    }
    pipe = String.fromCharCode(pipe.charCodeAt(0) + 1)
  }
  const ast = fromMarkdown(input, {
    extensions: [{ disable: noIndentedCode }, mathSyntax],
    mdastExtensions: [mathFromMarkdown()],
  })
  let source: string[] | undefined
  const protect = (node: Nodes) => {
    const p = node.position
    if (node.type === 'inlineMath' && p && p.start.line === p.end.line && rows.has(p.start.line)) {
      const start = p.start.offset ?? 0
      const end = p.end.offset ?? start
      let backslashes = 0
      for (let offset = start; offset < end; offset++) {
        const char = input[offset]
        if (char === '|' && backslashes % 2 === 0) {
          source ??= input.split('')
          source[offset] = pipe
        }
        backslashes = char === '\\' ? backslashes + 1 : 0
      }
    }
    if ('children' in node) {
      node.children.forEach(protect)
    }
  }
  protect(ast)
  return source ? { source: source.join(''), pipe } : { source: input }
}

function displayMath(input: string, paragraph: Paragraph): Nodes[] {
  const nodes: Nodes[] = []
  let children: Paragraph['children'] = []
  let removedPunctuation = 0
  const flush = () => {
    if (children.length) {
      nodes.push({ ...paragraph, children })
    }
    children = []
  }
  for (const [index, node] of paragraph.children.entries()) {
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (
      node.type === 'inlineMath' &&
      start !== undefined &&
      end !== undefined &&
      (input.startsWith('$$', start) ||
        input.startsWith('\\[', start) ||
        needsDisplayMath(node.value))
    ) {
      const lineStart =
        Math.max(input.lastIndexOf('\n', start - 1), input.lastIndexOf('\r', start - 1)) + 1
      const prefix = input.slice(Math.max(lineStart, paragraph.position?.start.offset ?? 0), start)
      const trailing = /^[\t ]*([.,;，。；])(?=[\t ]*(?:\r|\n|$))/.exec(input.slice(end))
      const next = paragraph.children[index + 1]
      const punctuation =
        trailing && next?.type === 'text' && next.value.startsWith(trailing[0]) ? trailing : null
      if (
        input.startsWith('\\[', start) ||
        (/^[\t >]*$/.test(prefix) && (punctuation || /^[\t ]*(?:\r|\n|$)/.test(input.slice(end))))
      ) {
        const prev = children.at(-1)
        if (prev?.type === 'text') {
          const value = prev.value.trimEnd()
          if (value) {
            children[children.length - 1] = { ...prev, value }
          } else {
            children.pop()
          }
        }
        flush()
        removedPunctuation = punctuation?.[0].length ?? 0
        nodes.push({
          type: 'math',
          value: punctuation ? punctuateDisplayMath(node.value, punctuation[1]) : node.value,
          position: node.position,
        })
        continue
      }
    }
    if (!children.length && nodes.length && node.type === 'text') {
      const value = node.value.slice(removedPunctuation).replace(/^[\t ]*(?:\r\n|\r|\n)?/, '')
      removedPunctuation = 0
      if (value) {
        children.push({ ...node, value })
      }
    } else {
      children.push(node)
    }
  }
  if (!nodes.length) {
    return [paragraph]
  }
  flush()
  return nodes
}

/**
 * 解析正文，并把渲染器不单独处理的节点提前换掉，渲染时无需再读原文：
 * - 传入 sources 时，[citation:N] 换成角标节点，找不到来源的直接去掉
 * - disableLink 时链接只保留文字
 * - 删除线保留原样的 ~ 定界符，脚注、引用式链接与定义显示原文
 */
export function toMdAst(
  input: string,
  { sources, disableLink }: { sources: Source[] | undefined; disableLink: boolean }
): Root {
  input = normalizeMathDelimiters(repairPunctuatedDisplays(input))
  const { source, pipe } = protectTableMath(input)
  const ast = fromMarkdown(source, {
    extensions: [
      // codeIndented 语法导致有前导空格的列表无法正常渲染
      { ...gfm(), disable: noIndentedCode },
      mathSyntax,
    ],
    mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown()],
  })
  if (sources) {
    const sourcesByIndex = new Map(sources.map((source) => [source.index, source]))
    findAndReplace(
      ast,
      [
        /\[citation:(\d+)\]/g,
        (_: string, index: string): CitationNode | '' => {
          const source = sourcesByIndex.get(Number(index))
          return source ? { type: 'citation', source } : ''
        },
      ],
      { ignore: ['linkReference'] }
    )
  }
  const raw = (node: Nodes) => input.slice(node.position?.start.offset, node.position?.end.offset)
  // 先处理子节点，再按需把当前节点换成若干节点
  const simplify = (node: Nodes): Nodes[] => {
    if ('children' in node) {
      ;(node as Parent).children = node.children.flatMap(simplify) as RootContent[]
    }
    switch (node.type) {
      case 'inlineMath':
      case 'math':
        return [
          {
            ...node,
            value: normalizeMathSource(pipe ? node.value.replaceAll(pipe, '|') : node.value),
          },
        ]
      case 'text':
        return [pipe ? { ...node, value: node.value.replaceAll(pipe, '|') } : node]
      case 'paragraph':
        return displayMath(input, node)
      case 'link':
        return disableLink ? node.children : [node]
      case 'delete': {
        // 解析器保证首尾定界符等长
        const delimiter = raw(node).match(/^~+/)?.[0] ?? ''
        return [text(delimiter), ...node.children, text(delimiter)]
      }
      case 'footnoteReference':
      case 'imageReference':
      case 'linkReference':
        return [text(raw(node))]
      case 'footnoteDefinition':
      case 'definition':
        return [{ type: 'paragraph', children: [text(raw(node))] }]
      default:
        return [node]
    }
  }
  simplify(ast)
  resolveEquationReferences(ast)
  return ast
}
