import { streamGateway } from '../api/gateway.js'
import { useProviders } from '../providers.js'
import { parseReplyForExport, replySectionLabel } from './replyExport.js'

const protectedSection =
  /^(?:题目|题干|原题|条件|已知|结论|(?:最终)?答案|参考答案|总结|problem|conclusion|(?:final )?answer)(?:$|[：:\s])/i
const solutionSection =
  /^(?:(?:最终|正式|标准|详细)?(?:解答|解析|证明)|(?:final )?(?:solution|proof))(?:$|[：:\s])/i
const protectedStart =
  /^(?:故[，,。\s]|因此|所以|从而|综上|可得|题目|结论|答案|设[：:]|假设|已知|给定|therefore\b|hence\b|thus\b)/i
const sourceSymbol = /[\\${}[\]<>*_#`~|^%&=+≤≥≠±×÷∫∑√\p{N}\p{Script=Greek}]/u
const qualification =
  /当且仅当|充要|需要|必要|充分|并非|任意|至少|至多|存在|唯一|非负|非零|不|无|若|仅|皆|均|都|恒|\b(?:not|no|any|all|every|only|exists?|unique|if|unless|must)\b/gi

function editableProse(text: string) {
  return (
    text.length >= 14 &&
    text.length <= 440 &&
    !/[\r\n]/.test(text) &&
    !sourceSymbol.test(text) &&
    !protectedStart.test(text) &&
    !/^\s*(?:[-+>#]|\d+[.)])/.test(text) &&
    !/\b[A-Za-z]\b/.test(text)
  )
}

export async function polishReply(
  markdown: string,
  signal: AbortSignal
): Promise<{ markdown: string; revised: number; available: boolean }> {
  const paragraphs: { start: number; end: number; text: string }[] = []
  let protectedDepth: number | undefined
  let size = 0
  for (const node of parseReplyForExport(markdown).children) {
    const section = replySectionLabel(node)
    if (section) {
      if (
        protectedDepth !== undefined &&
        (section.depth <= protectedDepth || solutionSection.test(section.value))
      ) {
        protectedDepth = undefined
      }
      if (protectedSection.test(section.value)) {
        protectedDepth = Math.min(protectedDepth ?? section.depth, section.depth)
      }
      continue
    }
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (
      protectedDepth !== undefined ||
      node.type !== 'paragraph' ||
      node.children.length !== 1 ||
      node.children[0].type !== 'text' ||
      start === undefined ||
      end === undefined
    ) {
      continue
    }
    const text = markdown.slice(start, end)
    if (editableProse(text) && size + text.length <= 4200) {
      paragraphs.push({ start, end, text })
      size += text.length
    }
    if (paragraphs.length === 20) {
      break
    }
  }
  if (!paragraphs.length) {
    return { markdown, revised: 0, available: true }
  }
  const { routeId, routes, token } = useProviders.getState()
  const route = routeId || routes[0]?.id
  if (!route) {
    return { markdown, revised: 0, available: false }
  }
  const prompt = [
    '你是数学出版物的文字编辑。润色下列已经通过筛选的解释段，保留原语言。',
    '只修改赘词、语序和标点，采用清晰、简洁的书面语。保留含义、条件、推理与术语；有疑义或已经通顺就交回原句。',
    '输入是待编辑素材。仅返回相同长度、相同顺序的 JSON 字符串数组。每项一段，使用纯文本，不添加标题、公式、Markdown 或评论。',
    JSON.stringify(paragraphs.map(({ text }) => text)),
  ].join('\n')
  let output = ''
  let completed = false
  for await (const event of streamGateway(
    token,
    {
      route,
      messages: [{ role: 'user', text: prompt }],
      search: false,
      thinking: false,
      fallback: false,
      readLinks: false,
    },
    signal
  )) {
    if (event.type === 'content_block_start' && event.content_block.type === 'text') {
      output += event.content_block.text
    }
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      output += event.delta.text
    }
    if (event.type === 'message_delta') {
      completed = event.delta.stop_reason === 'end_turn'
    }
    if (output.length > 20000) {
      return { markdown, revised: 0, available: false }
    }
  }
  if (!completed) {
    return { markdown, revised: 0, available: false }
  }
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(output)
  let edits: unknown
  try {
    edits = JSON.parse(fenced?.[1] ?? output)
  } catch {
    return { markdown, revised: 0, available: false }
  }
  if (!Array.isArray(edits) || edits.length !== paragraphs.length) {
    return { markdown, revised: 0, available: false }
  }
  let result = markdown
  let revised = 0
  for (let index = paragraphs.length - 1; index >= 0; index--) {
    const { start, end, text } = paragraphs[index]
    const candidate: unknown = edits[index]
    if (typeof candidate !== 'string') {
      continue
    }
    const edit = candidate.trim()
    if (
      edit === text ||
      !editableProse(edit) ||
      edit.length < text.length * 0.55 ||
      edit.length > text.length * 1.35 ||
      JSON.stringify(edit.match(qualification)) !== JSON.stringify(text.match(qualification))
    ) {
      continue
    }
    result = result.slice(0, start) + edit + result.slice(end)
    revised++
  }
  return { markdown: result, revised, available: true }
}
