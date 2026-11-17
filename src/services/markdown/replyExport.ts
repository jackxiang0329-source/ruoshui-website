import type { RootContent } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfm } from 'micromark-extension-gfm'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { math } from 'micromark-extension-llm-math'
import { mathFromMarkdown } from 'mdast-util-math'

const draftHeading =
  /^(?:(?:内部|推理|解答|思考|自检)?草稿|初稿|试算记录|自我纠错记录|内部备注|草稿备注|draft(?: notes?)?|scratch(?:pad| work))\s*[：:]?$/i
const opener =
  /^(?:(?:好[的呀]?|当然可以|没问题)[，,！!。.]\s*)?(?:下面|接下来)(?:给出|我将给出)(?:(?:本题的|一份|一个|完整|严格|详细|简洁|严谨|逐步|正式|最终|的)\s*)*(?:解答|解析|推导|证明)[。！!：:]?$|^(?:好[的呀]?|当然可以|没问题|sure|of course)[！!。.]?$/i
const closer =
  /^(?:如果(?:你)?(?:愿意|需要|想要|想)[，,\s]*(?:我(?:还)?可以|还可以)|(?:希望这(?:个解答|份解答)?(?:对你有帮助|能帮到你)|欢迎继续(?:提问|追问))|(?:let me know if|if you(?:'d like| want),? i can|hope this helps)\b)/i
const finalHeading =
  /^(?:题目|解答|证明|结论|最终(?:解答|答案|证明|结论)|正式(?:解答|证明)|修正后的(?:解答|证明)|final (?:solution|proof|answer))\s*[：:]?$/i

export function replySectionLabel(node: RootContent): { value: string; depth: number } | undefined {
  if (node.type === 'heading' && node.children.every((child) => child.type === 'text')) {
    return {
      value: node.children
        .map(({ value }) => value)
        .join('')
        .trim(),
      depth: node.depth,
    }
  }
  if (node.type === 'paragraph') {
    const child = node.children[0]
    if (child?.type === 'strong' && child.children.every((item) => item.type === 'text')) {
      const value = child.children
        .map((item) => item.value)
        .join('')
        .trim()
      if (node.children.length === 1 || finalHeading.test(value)) {
        return { value, depth: 6 }
      }
    }
    if (child?.type === 'text') {
      const leadingLabel = /^([^\n：:]{1,28}[：:])/.exec(child.value)?.[1]
      if (leadingLabel && finalHeading.test(leadingLabel)) {
        return { value: leadingLabel, depth: 6 }
      }
    }
  }
  return undefined
}

export function parseReplyForExport(source: string) {
  return fromMarkdown(source, {
    extensions: [
      { disable: { null: ['codeIndented'] } },
      gfm(),
      math({ singleDollarTextMath: true }),
    ],
    mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown()],
  })
}

export function cleanReplyForExport(source: string): string {
  const { children } = parseReplyForExport(source)
  const removed = new Set<number>()
  let draftDepth: number | undefined
  for (const [index, node] of children.entries()) {
    const heading = replySectionLabel(node)
    if (heading && draftHeading.test(heading.value)) {
      draftDepth = heading.depth
      removed.add(index)
      continue
    }
    if (
      heading &&
      draftDepth !== undefined &&
      (heading.depth <= draftDepth || finalHeading.test(heading.value))
    ) {
      draftDepth = undefined
    }
    if (
      draftDepth !== undefined ||
      (node.type === 'code' && node.lang?.toLowerCase() === 'draft')
    ) {
      removed.add(index)
    }
  }

  const stripBoundary = (reverse: boolean) => {
    const indices = [...children.keys()]
    if (reverse) {
      indices.reverse()
    }
    for (const index of indices) {
      if (removed.has(index)) {
        continue
      }
      const node = children[index]
      if (node.type === 'thematicBreak') {
        removed.add(index)
        continue
      }
      if (
        node.type !== 'paragraph' ||
        node.children.length !== 1 ||
        node.children[0].type !== 'text'
      ) {
        break
      }
      const value = node.children[0].value.trim()
      if (value.length > 180 || value.includes('\n')) {
        break
      }
      if (reverse && closer.test(value)) {
        removed.add(index)
        continue
      }
      // Keep the actual explanation when it shares a paragraph with a salutation.
      if (!reverse && opener.test(value)) {
        removed.add(index)
        continue
      }
      break
    }
  }
  stripBoundary(false)
  stripBoundary(true)

  let cleaned = source
  for (const index of [...removed].sort((a, b) => b - a)) {
    const { position } = children[index]
    const start = position?.start.offset
    const end = position?.end.offset
    if (start !== undefined && end !== undefined) {
      cleaned = cleaned.slice(0, start) + cleaned.slice(end)
    }
  }
  return cleaned.trim()
}
