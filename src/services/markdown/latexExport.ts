import type { Nodes } from 'mdast'
import { isDisplayEnvironment, normalizeMathSource } from './mathSource.js'
import { toMdAst } from './parse.js'
import { latexTemplates, type LatexTemplate } from './latexTemplates.js'

export type LatexEngine = 'pdflatex' | 'xelatex'

const chinese = /\p{Script=Han}/u
const fullDocument = /\\(?:documentclass\b|begin\s*\{document\})/
const unicodePreamble =
  /\b(?:ctex(?:art|book|rep)?|xeCJK|fontspec|unicode-math)\b|\\set(?:main|sans|mono|math)font/
const declaredEngine = /^%\s*!\s*tex\s+program\s*=\s*(xeLaTeX|pdfLaTeX)\b/im
const cjkStart = String.raw`\begin{CJK*}{UTF8}{gbsn}`
const cjkEnd = String.raw`\end{CJK*}`

export function latexEngine(source: string): LatexEngine {
  const declared = declaredEngine.exec(source)?.[1]
  if (declared) {
    return declared.toLowerCase() === 'xelatex' ? 'xelatex' : 'pdflatex'
  }
  if (/\bCJKutf8\b/.test(source)) {
    return 'pdflatex'
  }
  return chinese.test(source) || unicodePreamble.test(source) ? 'xelatex' : 'pdflatex'
}

const wrap = (body: string, template?: LatexTemplate) => {
  const cjk = chinese.test(body)
  const style = template ? latexTemplates[template] : undefined
  const headings = style
    ? String.raw`\usepackage{xcolor}
\definecolor{SolutionAccent}{HTML}{${style.accent}}
\definecolor{SolutionInk}{HTML}{${style.ink}}
\setlength{\emergencystretch}{2em}
\renewcommand{\arraystretch}{${style.rows}}
\newcommand{\SolutionTitle}[1]{\par\begingroup${'\\' + style.align}\color{SolutionAccent}${'\\' + style.title}\bfseries #1\par\endgroup
  \vspace{0.36em}${style.rule !== '0pt' ? String.raw`{\color{SolutionAccent}\hrule height ${style.rule}}` : ''}\vspace{0.80em}}
\newcommand{\SolutionHeading}[2]{\par\addvspace{0.95em}\noindent{\color{SolutionAccent}#1\bfseries #2}\par\nobreak\vspace{0.12em}}`
    : ''
  return String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=${style?.margin ?? 25}mm]{geometry}
\usepackage{amsmath,amssymb,amsthm,mathtools,bm}
\usepackage{array,tabularx,booktabs}
${cjk ? String.raw`\usepackage{CJKutf8}` : ''}
${headings}
\setlength{\parindent}{0pt}
\setlength{\parskip}{${style?.paragraph ?? 5}pt plus 2pt}
\linespread{${style?.spread ?? '1.1'}}
\raggedbottom
\allowdisplaybreaks[2]
\begin{document}
${style ? String.raw`\color{SolutionInk}` : ''}
${cjk ? [cjkStart, body, cjkEnd].join('\n') : body}
\end{document}
`
}

const display = (source: string) => {
  const value = normalizeMathSource(source.trim())
  return isDisplayEnvironment(value) ? value : `\\[\n${value}\n\\]`
}

export function prepareLatexSource(source: string, template?: LatexTemplate): string {
  const value = source.trim()
  if (fullDocument.test(value)) {
    if (
      chinese.test(value) &&
      !unicodePreamble.test(value) &&
      !declaredEngine.test(value) &&
      /\\documentclass\s*(?:\[[^\]]*\]\s*)?\{(?:article|report|book)\}/.test(value) &&
      !/\bCJKutf8\b|\\begin\{CJK\*?\}/.test(value)
    ) {
      return source.replace(/\\begin\{document\}([\s\S]*?)\\end\{document\}/, (_, body: string) =>
        [
          String.raw`\usepackage{CJKutf8}`,
          String.raw`\begin{document}`,
          cjkStart,
          body,
          cjkEnd,
          String.raw`\end{document}`,
        ].join('\n')
      )
    }
    return source
  }
  if (value.startsWith('$$') && value.endsWith('$$')) {
    return wrap(display(value.slice(2, -2)), template)
  }
  if (
    value.startsWith('\\[') &&
    value.endsWith('\\]') &&
    isDisplayEnvironment(value.slice(2, -2))
  ) {
    return wrap(display(value.slice(2, -2)), template)
  }
  if (
    value.startsWith('\\[') ||
    value.startsWith('\\(') ||
    value.startsWith('$') ||
    /\\(?:section|subsection|begin\{(?:proof|enumerate|itemize|table|figure|theorem)\})/.test(value)
  ) {
    return wrap(value, template)
  }
  return wrap(display(value), template)
}

const escapes: Record<string, string> = {
  '\\': String.raw`\textbackslash{}`,
  '~': String.raw`\textasciitilde{}`,
  '^': String.raw`\textasciicircum{}`,
}
const protect = (text: string) =>
  text.replace(/[\\{}$&#_%~^]/g, (char) => escapes[char] ?? `\\${char}`)

const phrase = (node: Nodes): string => {
  switch (node.type) {
    case 'text':
      return protect(node.value)
    case 'inlineMath':
      return `\\(${node.value}\\)`
    case 'inlineCode':
      return `\\texttt{${protect(node.value)}}`
    case 'strong':
      return `\\textbf{${node.children.map(phrase).join('')}}`
    case 'emphasis':
      return `\\emph{${node.children.map(phrase).join('')}}`
    case 'break':
      return '\\newline{}\n'
    case 'image':
      return protect(node.alt || node.url)
    case 'citation':
      return ''
    case 'html':
      return /^<br\s*\/?>$/i.test(node.value) ? '\\newline{}\n' : protect(node.value)
    default:
      return 'children' in node ? node.children.map(phrase).join('') : ''
  }
}

function block(node: Nodes): string {
  switch (node.type) {
    case 'math':
      return display(node.value)
    case 'heading': {
      const title = node.children.map(phrase).join('')
      const size = node.depth <= 2 ? '\\large' : '\\normalsize'
      return `\\SolutionHeading{${size}}{${title}}`
    }
    case 'paragraph':
      return node.children.map(phrase).join('')
    case 'list': {
      const env = node.ordered ? 'enumerate' : 'itemize'
      const items = node.children.map((item) => `\\item ${item.children.map(block).join('\n\n')}`)
      return [`\\begin{${env}}`, ...items, `\\end{${env}}`].join('\n')
    }
    case 'blockquote':
      return `\\begin{quote}\n${node.children.map(block).join('\n\n')}\n\\end{quote}`
    case 'thematicBreak':
      return '\\medskip\\hrule\\medskip'
    case 'code':
      return `\\begin{quote}\\small\\ttfamily\n${node.value.split('\n').map(protect).join('\\par\n')}\n\\end{quote}`
    case 'table': {
      const columns = Math.max(...node.children.map((row) => row.children.length))
      const rows = node.children.map(
        (row) =>
          Array.from(
            { length: columns },
            (_, index) => row.children[index]?.children.map(phrase).join('') ?? ''
          ).join(' & ') + ' \\\\'
      )
      return [
        `\\begin{tabularx}{\\linewidth}{@{}${'X'.repeat(columns)}@{}}`,
        '\\toprule',
        rows[0],
        '\\midrule',
        ...rows.slice(1),
        '\\bottomrule',
        '\\end{tabularx}',
      ].join('\n')
    }
    default:
      return phrase(node)
  }
}

export function latexFromReply(markdown: string, template: LatexTemplate = 'book'): string {
  const { children } = toMdAst(markdown, { disableLink: false, sources: [] })
  if (
    children.length === 1 &&
    children[0].type === 'code' &&
    /^(?:latex|tex)$/i.test(children[0].lang ?? '')
  ) {
    return prepareLatexSource(children[0].value, template)
  }
  return wrap(
    children
      .map((node, index) =>
        index === 0 && node.type === 'heading' && node.depth === 1
          ? `\\SolutionTitle{${node.children.map(phrase).join('')}}`
          : block(node)
      )
      .filter(Boolean)
      .join('\n\n'),
    template
  )
}
