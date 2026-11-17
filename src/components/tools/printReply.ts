export async function printReply(source: HTMLElement) {
  const preview = window.open('about:blank', '_blank')
  if (!preview) {
    throw new Error('浏览器拦截了打印窗口。允许弹出窗口后可重试。')
  }
  preview.opener = null
  const doc = preview.document
  doc.title = '数学解答'
  doc.documentElement.lang = document.documentElement.lang
  const styles = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
    (link) => {
      const copy = doc.createElement('link')
      copy.rel = 'stylesheet'
      copy.href = link.href
      return new Promise<void>((resolve) => {
        copy.onload = copy.onerror = () => resolve()
        doc.head.append(copy)
      })
    }
  )
  const rules = doc.createElement('style')
  rules.textContent = `
    @page { size: A4; margin: 18mm; }
    html { color-scheme: light; }
    body { margin: 0 auto; max-width: 174mm; background: white; color: #111; }
    main.ds-markdown { color: #111; font-size: 11pt; }
    main h1, main h2, main h3 { break-after: avoid; }
    main .katex-display, main tr { break-inside: avoid; }
    main .ds-markdown-math.katex-display, main .markdown-table-wrapper { overflow: visible; }
    main table { max-width: 100%; overflow-wrap: anywhere; }
    main pre { white-space: pre-wrap; overflow-wrap: anywhere; }
  `
  doc.head.append(rules)
  const answer = doc.createElement('main')
  answer.className = 'ds-markdown'
  answer.append(...[...source.childNodes].map((node) => doc.importNode(node, true)))
  answer.querySelectorAll('button').forEach((button) => button.remove())
  doc.body.append(answer)
  await Promise.race([
    Promise.all(styles).then(() => doc.fonts.ready),
    new Promise((resolve) => window.setTimeout(resolve, 5000)),
  ])
  if (!preview.closed) {
    preview.focus()
    preview.print()
  }
}
