import type { Nodes } from 'mdast'
import { toMdAst } from './parse.js'

export function plainText(node: Nodes): string {
  switch (node.type) {
    case 'text':
    case 'equationReference':
    case 'code':
    case 'inlineCode':
      return node.value
    case 'inlineMath':
      return '\\(' + node.value + '\\)'
    case 'math':
      return ['\\[', node.value, '\\]'].join('\n')
    case 'link': {
      const label = node.children.map(plainText).join('')
      return label && label !== node.url ? `${label} (${node.url})` : node.url
    }
    case 'image':
      return node.alt || node.url
    case 'break':
      return '\n'
    case 'html':
      return /^<br\s*\/?>$/i.test(node.value) ? '\n' : node.value
    case 'list':
      return node.children
        .map((item, index) => {
          const prefix = node.ordered ? `${(node.start ?? 1) + index}. ` : '- '
          const [first, ...rest] = item.children.map(plainText).join('\n').split('\n')
          return [prefix + first, ...rest.map((line) => ' '.repeat(prefix.length) + line)].join(
            '\n'
          )
        })
        .join('\n')
    case 'table':
      return node.children.map(plainText).join('\n')
    case 'tableRow':
      return node.children.map(plainText).join('\t')
    case 'root':
    case 'blockquote':
      return node.children.map(plainText).filter(Boolean).join('\n\n')
    default:
      return 'children' in node ? node.children.map(plainText).join('') : ''
  }
}

export function plainReplyText(markdown: string): string {
  return plainText(toMdAst(markdown, { disableLink: false, sources: [] })).trim()
}
