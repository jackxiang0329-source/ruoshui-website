import type { Nodes } from 'mdast'
import { normalizeMathSource } from './mathSource.js'
import { toMdAst } from './parse.js'

function formulaIssue(source: string): string | undefined {
  const groups: string[] = []
  const environments: string[] = []
  const tokens = /\\(begin|end)\s*\{([^{}\n]+)\}|\\[a-zA-Z@]+|\\[\s\S]|%[^\n\r]*|[{}]/g
  for (const [token, command, environment] of source.matchAll(tokens)) {
    if (command === 'begin') {
      environments.push(environment)
    } else if (command === 'end') {
      const opened = environments.pop()
      if (opened !== environment) {
        return opened
          ? `环境 ${opened} 与 \\end{${environment}} 不匹配。`
          : `\\end{${environment}} 缺少对应的 \\begin。`
      }
    } else if (token === '{') {
      groups.push(token)
    } else if (token === '}' && !groups.pop()) {
      return '出现多余的右花括号 }。'
    }
  }
  if (environments.length) {
    return `环境 ${environments.at(-1)} 缺少对应的 \\end。`
  }
  return groups.length ? '缺少右花括号 }。' : undefined
}

/** Check only formulas in Markdown. Complete TeX documents are diagnosed by TeX itself. */
export function checkReplyFormulas(markdown: string): string[] {
  const root = toMdAst(markdown, { disableLink: false, sources: [] })
  const issues: string[] = []
  const visit = (node: Nodes) => {
    if (issues.length >= 5) {
      return
    }
    if (node.type === 'math' || node.type === 'inlineMath') {
      const issue = formulaIssue(normalizeMathSource(node.value))
      if (issue) {
        const where = node.position ? `第 ${node.position.start.line} 行公式` : '公式'
        issues.push(`${where}：${issue}`)
      }
    } else if ('children' in node) {
      node.children.forEach(visit)
    }
  }
  visit(root)
  return issues
}

export function normalizeProjectFilename(name: string): string {
  const parts: string[] = []
  for (const part of name.replaceAll('\\', '/').split('/')) {
    if (!part || part === '.') {
      continue
    }
    if (part.includes('\0') || /[\r\n]/.test(part) || (part === '..' && !parts.pop())) {
      throw new Error(`项目文件名或路径无效：${name}`)
    }
    if (part !== '..') {
      parts.push(part)
    }
  }
  if (!parts.length) {
    throw new Error(`项目文件名或路径无效：${name}`)
  }
  return parts.join('/')
}

export function checkProjectPaths(main: string, attachments: string[]): string[] {
  const paths = new Set([normalizeProjectFilename(main)])
  return attachments.map((name) => {
    const path = normalizeProjectFilename(name)
    if (paths.has(path)) {
      throw new Error(`项目中有同名文件「${path}」，请保留一个或重命名后重新添加。`)
    }
    paths.add(path)
    return path
  })
}

export function isTemporaryLatexFailure(message: string): boolean {
  return /network|failed to fetch|fetch failed|load failed|timed?\s*out|timeout|worker (?:init|error)|failed to (?:load|download|fetch|decompress)|未能下载|WebAssembly\.(?:CompileError|LinkError)/i.test(
    message
  )
}

export function latexProblem(details: string, log: string): string {
  const missing = /(?:LaTeX Error:\s*)?File [`'"]([^`'"]+)['"] not found/i.exec(
    log + '\n' + details
  )?.[1]
  if (missing) {
    return `缺少文件「${missing}」。若它属于当前项目，请按源码里的相对路径添加。`
  }
  if (
    /requires (?:either )?xetex|XeTeX is required|cannot-use-pdftex|requires xetex or luatex/i.test(
      log + '\n' + details
    )
  ) {
    return '此源码需要 XeLaTeX，请检查所选引擎及字体依赖。'
  }
  if (
    /requires (?:only )?luatex|LuaTeX is required|undefined control sequence[\s\S]{0,180}\\directlua/i.test(
      log + '\n' + details
    )
  ) {
    return '此源码需要 LuaLaTeX，网页支持 pdfLaTeX 和 XeLaTeX，可下载源码继续处理。'
  }
  return details
}
