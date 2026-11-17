import type { Heading, Nodes, RootContent } from 'mdast'

const subject = /^(?:题目|问题|例题|练习|定义|problem|exercise|definition)(?=$|[\s：:（(。]|\d)/i
const theorem = /^(?:定理|引理|命题|推论|theorem|lemma|proposition|corollary)(?=$|[\s：:（(。]|\d)/i
const answer =
  /^(?:(?:最终|正式|标准)?(?:解答|解析|证明|结论)|解|(?:final )?(?:solution|proof|conclusion|answer))(?=$|[\s：:（(。]|\d)/i

export function bookHeadingKind(text: string) {
  if (subject.test(text)) {
    return 'Problem'
  }
  if (theorem.test(text)) {
    return 'Theorem'
  }
  if (answer.test(text)) {
    return 'Solution'
  }
  return undefined
}

export function bookLeadKind(text: string) {
  return text.length <= 16 && /^(?:[\p{L}\d]+(?:[ .][\p{L}\d]+)*[:：]?)$/u.test(text)
    ? bookHeadingKind(text)
    : undefined
}

export function headingLabel(node: Nodes): string {
  if ('value' in node && typeof node.value === 'string') {
    return node.value
  }
  return 'children' in node ? node.children.map(headingLabel).join('') : ''
}

export function bookTitle(children: RootContent[]): Heading | undefined {
  const first = children[0]
  return first?.type === 'heading' && !bookHeadingKind(headingLabel(first).trim())
    ? first
    : undefined
}
