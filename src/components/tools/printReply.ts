import { appUrl } from '../../app/basePath.js'
import { createElement, Fragment } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { bookHeadingKind, bookLeadKind, bookTitle } from '../../services/markdown/bookLayout.js'
import { toMdAst } from '../../services/markdown/parse.js'
import { latexTemplates, type LatexTemplate } from '../../services/markdown/latexTemplates.js'
import { ensureKatex } from '../../services/markdown/katex.js'
import { MarkdownAstRenderer } from '../markdown/MarkdownAstRenderer.js'

const addStyle = (doc: Document, path: string) =>
  new Promise<void>((resolve, reject) => {
    const link = doc.createElement('link')
    link.rel = 'stylesheet'
    link.href = new URL(appUrl(`static/print/${path}`), location.href).href
    link.onload = () => resolve()
    link.onerror = () => reject(new Error('预览样式未能加载，请关闭预览后重试。'))
    doc.head.append(link)
  })

function fitEquations(article: HTMLElement) {
  for (const block of article.querySelectorAll<HTMLElement>('.katex-display')) {
    const formula = block.querySelector<HTMLElement>(':scope > .katex')
    if (formula) {
      formula.style.zoom = '1'
      const width = formula.getBoundingClientRect().width
      if (width > block.clientWidth && block.clientWidth > 0) {
        formula.style.zoom = String(block.clientWidth / width)
      }
    }
  }
}

function markBookSections(article: HTMLElement) {
  for (const mark of article.querySelectorAll<HTMLElement>(
    '.print-book-body :is(h1, h2, h3, h4, h5, h6), .print-book-body p > strong:first-child'
  )) {
    const label = (mark.textContent ?? '').trim()
    const kind = mark.tagName === 'STRONG' ? bookLeadKind(label) : bookHeadingKind(label)
    if (kind) {
      mark.dataset.bookSection = kind
    }
  }
}

export async function printReply(template: LatexTemplate, prepare: () => Promise<string>) {
  const preview = window.open('about:blank', '_blank')
  if (!preview) {
    throw new Error('浏览器拦截了打印窗口。允许弹出窗口后可重试。')
  }
  preview.opener = null
  const doc = preview.document
  const chinese = document.documentElement.lang.startsWith('zh')
  doc.title = chinese ? '题解' : 'Solution'
  doc.documentElement.lang = document.documentElement.lang
  const viewport = doc.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1'
  doc.head.append(viewport)

  const tools = doc.createElement('header')
  tools.className = 'print-controls'
  const button = doc.createElement('button')
  button.type = 'button'
  button.disabled = true
  button.textContent = chinese ? '打印 / 另存为 PDF' : 'Print / Save as PDF'
  const status = doc.createElement('span')
  status.setAttribute('role', 'status')
  status.textContent = chinese ? '正在准备正文与排版…' : 'Preparing the manuscript…'
  tools.append(button, status)

  const article = doc.createElement('main')
  article.className = 'print-article'
  const theme = latexTemplates[template]
  article.dataset.template = template
  article.style.setProperty('--accent', '#' + theme.accent)
  article.style.setProperty('--text', '#' + theme.ink)
  article.style.setProperty('--margin', theme.margin + 'mm')
  const pageStyle = doc.createElement('style')
  const pageNumber =
    template === 'book'
      ? '@bottom-center { content: counter(page); color: #264f89; font: 10pt Georgia; }'
      : ''
  pageStyle.textContent = `@page { size: A4; margin: ${theme.margin}mm; ${pageNumber} }`
  doc.body.append(tools, article)

  let timer = 0
  try {
    const markdown = await prepare()
    if (preview.closed) {
      return
    }
    const ready = (async () => {
      await Promise.all([
        addStyle(doc, 'article.css'),
        addStyle(doc, 'katex.min.css'),
        ensureKatex(),
      ])
      if (preview.closed) {
        return
      }
      doc.head.append(pageStyle)
      const ast = toMdAst(markdown, { disableLink: false, sources: [] })
      const root = createRoot(article)
      preview.addEventListener('pagehide', () => root.unmount(), { once: true })
      const render = (tree = ast, className?: string) =>
        createElement(MarkdownAstRenderer, { ast: tree, onUpdate: () => {}, className })
      if (template === 'book') {
        const title = bookTitle(ast.children)
        const isChinese = /\p{Script=Han}/u.test(markdown)
        const heading = title
          ? render({ ...ast, children: [title] })
          : createElement('h1', null, isChinese ? '对话题解' : 'Solution')
        const cover = createElement(
          'header',
          { className: 'print-book-title' },
          createElement('p', null, isChinese ? '三千弱水' : 'San Qian Ruo Shui'),
          heading
        )
        const content = title ? { ...ast, children: ast.children.slice(1) } : ast
        flushSync(() =>
          root.render(createElement(Fragment, null, cover, render(content, 'print-book-body')))
        )
        markBookSections(article)
      } else {
        flushSync(() => root.render(render()))
      }
      await doc.fonts.ready
    })()
    const deadline = new Promise<never>((_, reject) => {
      timer = window.setTimeout(
        () =>
          reject(
            new Error(
              chinese
                ? '排版加载超时，请关闭预览后重试。'
                : 'Layout loading timed out. Close the preview and try again.'
            )
          ),
        12000
      )
    })
    await Promise.race([ready, deadline])
  } catch (error) {
    if (!preview.closed) {
      status.textContent = error instanceof Error ? error.message : String(error)
    }
    throw error
  } finally {
    window.clearTimeout(timer)
  }
  if (preview.closed) {
    return
  }
  const fit = () => fitEquations(article)
  fit()
  preview.addEventListener('resize', fit)
  preview.addEventListener('beforeprint', fit)
  button.addEventListener('click', () => preview.print())
  button.disabled = false
  status.remove()
  button.focus()
}
