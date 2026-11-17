const displayEnvironment =
  /^(?:\s*)\\begin\{(align\*?|alignat\*?|flalign\*?|gather\*?|multline\*?|equation\*?)\}/

export const isDisplayEnvironment = (value: string) => displayEnvironment.test(value)

const displayEnding =
  /(?:\s*(?:\\(?:tag\*?|label)\{[^{}]+\}|\\(?:notag|nonumber)\b|\\end\{(?:(?:align(?:at)?|flalign|gather|multline|equation)\*?|aligned(?:at)?|gathered|split)\}))+\s*$/
const widePunctuation: Record<string, string> = { '。': '.', '，': ',', '；': ';' }

export function punctuateDisplayMath(value: string, punctuation: string): string {
  const mark = widePunctuation[punctuation] ?? punctuation
  const ending = displayEnding.exec(value)
  const body = value.slice(0, ending?.index).trimEnd()
  return body.endsWith(mark) ? value : body + mark + (ending?.[0] ?? '')
}

// Repair the common case of an extra string-escaping layer without changing TeX row breaks.
const escapedCommand =
  /(?<!\\)\\\\(?=(?:[dt]?frac|sqrt|begin|end|left|right|sum|prod|i{0,2}int|lim|text|operatorname|math[a-z]+|boldsymbol|alpha|beta|gamma|pi|theta|infty|cdot|times)\b)/g

export function normalizeMathSource(value: string): string {
  const restored = value.replace(escapedCommand, '\\')
  return restored === value ? value : restored.replace(/(?<!\\)\\{4}(?!\\)/g, '\\\\')
}

const trailingTag = /(\\tag\*?\{[^{}]+\}(?:\s*\\label\{[\w:.-]+\})?)\s*$/
const relation =
  /^(?:=|<|>|≤|≥|≈|\\(?:leq?|geq?|ne(?:q)?|approx|equiv|sim|to|Rightarrow|Leftrightarrow))$/
const displayBlock = /^\\begin\{(equation|multline|flalign)(\*?)\}([\s\S]*?)\\end\{\1\2\}$/
const columnBudget = 42
const structuredDisplay = /^\\begin\{(?:aligned|alignedat|gathered|split|cases|[pbBvV]?matrix)\}/

// Only break flat expressions. Preserve manual environments and ambiguous delimiters.
function topLevelTokens(source: string) {
  const tokens: { value: string; offset: number }[] = []
  const brackets: string[] = []
  const closing = { '{': '}', '(': ')', '[': ']' } as Record<string, string>
  for (const match of source.matchAll(/\\[a-zA-Z]+|\\[\s\S]|[<>=]+|[^\s]/g)) {
    const { 0: value, index: offset } = match
    if (closing[value]) {
      brackets.push(closing[value])
    } else if (/^[})\]]$/.test(value)) {
      if (brackets.pop() !== value) {
        return []
      }
    } else if (!brackets.length) {
      tokens.push({ value, offset })
    }
  }
  return brackets.length ? [] : tokens
}

const visualLength = (source: string) =>
  source.replace(/\\[a-zA-Z]+/g, 'X').replace(/[{}\s]/g, '').length

export function needsDisplayMath(source: string): boolean {
  return (
    isDisplayEnvironment(source) ||
    structuredDisplay.test(source.trim()) ||
    trailingTag.test(source) ||
    visualLength(source) > columnBudget
  )
}

function alignRows(source: string, budget: number): string {
  if (source.length > 4096 || /\\(?:begin|end|left|right|big[a-zA-Z]*|tag)\b|[|%]/.test(source)) {
    return source
  }
  const tokens = topLevelTokens(source)
  const rowBreaks = tokens.filter(({ value }) => value === '\\\\')
  if (rowBreaks.length) {
    if (tokens.some(({ value }) => value === '&')) {
      return '\\begin{aligned}\n' + source + '\n\\end{aligned}'
    }
    if (!/\\\\\s*\[/.test(source)) {
      const rows = rowBreaks.map(({ offset }) => offset).concat(source.length)
      let start = 0
      const rowText = rows.map((end) => {
        const row = source.slice(start, end).trim()
        start = end + 2
        return row
      })
      const positions = rowText.map((row) =>
        topLevelTokens(row).find(({ value }) => relation.test(value))
      )
      if (positions.every((point) => point !== undefined)) {
        return (
          '\\begin{aligned}\n' +
          rowText
            .map((row, index) => {
              const offset = positions[index]?.offset ?? 0
              return row.slice(0, offset) + '&' + row.slice(offset)
            })
            .join(' \\\\\n') +
          '\n\\end{aligned}'
        )
      }
    }
    return '\\begin{gathered}\n' + source + '\n\\end{gathered}'
  }
  if (tokens.some(({ value }) => value === '&') || visualLength(source) <= budget) {
    return source
  }
  const anchor = tokens.findIndex(({ value }) => relation.test(value))
  if (anchor < 0) {
    return source
  }
  const start = tokens[anchor].offset
  const points = tokens.slice(anchor + 1).filter(({ value, offset }) => {
    if (relation.test(value)) {
      return true
    }
    if (value !== '+' && value !== '-' && value !== '−') {
      return false
    }
    return /[a-zA-Z0-9}\])]\s*$/.test(source.slice(0, offset))
  })
  let from = 0
  let lastFit: (typeof points)[number] | undefined
  const edges: typeof points = []
  for (const point of [...points, { value: '', offset: source.length }]) {
    if (lastFit && visualLength(source.slice(from, point.offset)) > budget) {
      edges.push(lastFit)
      from = lastFit.offset
      lastFit = undefined
    }
    if (point.offset < source.length && visualLength(source.slice(from, point.offset)) >= 9) {
      lastFit = point
    }
  }
  if (!edges.length) {
    return source
  }
  const rows = [source.slice(0, start) + '&' + source.slice(start, edges[0].offset).trimEnd()]
  for (const [index, edge] of edges.entries()) {
    const tail = source.slice(edge.offset, edges[index + 1]?.offset).trimEnd()
    rows.push((relation.test(edge.value) ? '&' : '&\\quad {}') + tail)
  }
  return '\\begin{aligned}\n' + rows.join(' \\\\\n') + '\n\\end{aligned}'
}

/** Shared by the reader and generated PDF. TeX source documents are processed separately. */
export function formatDisplayMath(source: string, target: 'web' | 'latex'): string {
  let value = normalizeMathSource(source.trim())
  if (value.startsWith('\\[') && value.endsWith('\\]')) {
    value = value.slice(2, -2).trim()
  }
  const block = displayBlock.exec(value)
  if (block) {
    const [, name, starred, content] = block
    if (name === 'equation') {
      return (
        '\\begin{equation' +
        starred +
        '}\n' +
        formatDisplayMath(content, target) +
        '\n\\end{equation' +
        starred +
        '}'
      )
    }
    if (target === 'web' && name === 'flalign') {
      return '\\begin{align' + starred + '}' + content + '\\end{align' + starred + '}'
    }
    if (target === 'web' && name === 'multline') {
      const tag = trailingTag.exec(content.trim())
      const body = tag ? content.trim().slice(0, tag.index) : content
      return (
        '\\begin{equation' +
        starred +
        '}\\begin{gathered}' +
        body +
        '\\end{gathered}' +
        (tag?.[0] ?? '') +
        '\\end{equation' +
        starred +
        '}'
      )
    }
    return value
  }
  const tag = trailingTag.exec(value)
  const body = tag ? value.slice(0, tag.index).trimEnd() : value
  const result = alignRows(body, tag ? 30 : columnBudget)
  return tag ? result + '\n' + tag[0] : result
}
