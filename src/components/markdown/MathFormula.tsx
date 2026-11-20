import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ensureKatex, type Katex } from '../../services/markdown/katex.js'
import { useTranslate } from '../../i18n/index.js'
import { copyText } from '../../utils/clipboard.js'
import { Modal } from '../base/Modal.js'
import { formatDisplayMath } from '../../services/markdown/mathSource.js'

/** renderToString 外层包裹的标签，组件自己渲染外层，这里切掉 */
const KATEX_WRAPPER = {
  inline: ['<span class="katex">', '</span>'],
  display: ['<span class="katex-display leqno"><span class="katex">', '</span></span>'],
} as const

type MathHtmlResult = {
  html: string
  renderMode: 'katex' | 'fallback'
}

const noop = () => {}

/**
 * Fit a KaTeX formula to the actual chat column on phones.
 * Reset to its natural font size on every measurement so rotations and
 * accessibility font changes never compound the previous scale.
 */
const mobileMathQuery = '(max-width: 767px), (hover: none) and (pointer: coarse)'

function useMobileMathFit(ref: RefObject<HTMLSpanElement>, html: string, inline: boolean) {
  useLayoutEffect(() => {
    const frame = ref.current
    if (!frame) return

    const content = inline ? frame : frame.querySelector<HTMLElement>(':scope > .katex')
    if (!content) return
    const container = inline
      ? frame.closest<HTMLElement>('.ds-markdown-paragraph, li, td, th, blockquote, .ds-markdown')
      : frame
    if (!container) return

    const media = window.matchMedia(mobileMathQuery)
    let animation = 0
    const fit = () => {
      content.style.removeProperty('font-size')
      if (!media.matches) return

      const available = container.clientWidth - (inline ? 6 : 10)
      if (available <= 0) return

      const naturalWidth = Math.max(content.scrollWidth, content.getBoundingClientRect().width)
      const naturalSize = Number.parseFloat(window.getComputedStyle(content).fontSize)
      if (naturalWidth > available && Number.isFinite(naturalSize)) {
        const fontSize = Math.max(1, (naturalSize * available) / naturalWidth)
        content.style.fontSize = fontSize.toFixed(2) + 'px'
      }
    }
    const schedule = () => {
      window.cancelAnimationFrame(animation)
      animation = window.requestAnimationFrame(fit)
    }

    fit()
    const observer = new ResizeObserver(schedule)
    observer.observe(container)
    media.addEventListener('change', schedule)
    window.addEventListener('resize', schedule)
    void document.fonts?.ready.then(schedule)
    return () => {
      window.cancelAnimationFrame(animation)
      observer.disconnect()
      media.removeEventListener('change', schedule)
      window.removeEventListener('resize', schedule)
      content.style.removeProperty('font-size')
    }
  }, [ref, html, inline])
}

/** KaTeX 渲染公式。暂时无法渲染时显示本条公式源码。 */
const useMathHtml = (input: string, isInline: boolean): MathHtmlResult => {
  const katexRef = useRef(ensureKatex())
  const [katex, setKatex] = useState<Katex | null>(
    katexRef.current instanceof Promise ? null : katexRef.current
  )

  useEffect(() => {
    if (katexRef.current instanceof Promise) {
      katexRef.current.then(setKatex, noop)
    }
  }, [])

  return useMemo((): MathHtmlResult => {
    if (!katex) {
      return { html: input, renderMode: 'fallback' }
    }
    try {
      const [prefix, suffix] = KATEX_WRAPPER[isInline ? 'inline' : 'display']
      const html = katex
        .renderToString(isInline ? input : formatDisplayMath(input, 'web'), {
          throwOnError: true,
          strict: false,
          displayMode: !isInline,
          leqno: !isInline,
        })
        .slice(prefix.length, -suffix.length)
      return { html, renderMode: 'katex' }
    } catch {
      return { html: input, renderMode: 'fallback' }
    }
  }, [input, isInline, katex])
}

export const MathBlock = memo(function MathBlock({
  value,
  source,
  anchor,
  interactive,
}: {
  value: string
  source?: string
  anchor?: string
  interactive?: boolean
}) {
  const formula = useMathHtml(value, false)
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState<boolean>()
  const latex = source ?? value
  const fitRef = useRef<HTMLSpanElement>(null)
  useMobileMathFit(fitRef, formula.html, false)
  const render = (id?: string, fit = false) =>
    formula.renderMode === 'fallback' ? (
      <pre
        id={id}
        tabIndex={id ? -1 : undefined}
        className="ds-markdown-math ds-markdown-math-source"
      >
        {formula.html}
      </pre>
    ) : (
      <span
        ref={fit ? fitRef : undefined}
        id={id}
        tabIndex={id ? -1 : undefined}
        className="katex-display leqno ds-markdown-math"
      >
        <span className="katex" dangerouslySetInnerHTML={{ __html: formula.html }} />
      </span>
    )
  if (!interactive) {
    return render(anchor, true)
  }
  return (
    <div className="ds-formula">
      {render(anchor, true)}
      <button
        className="ds-formula-inspect"
        type="button"
        onClick={() => {
          setCopied(undefined)
          setOpen(true)
        }}
      >
        {t('formulaInspect')}
      </button>
      {open ? (
        <Modal title={t('formulaInspect')} closable onClose={() => setOpen(false)}>
          <div className="ds-formula-zoom">{render()}</div>
          <pre className="ds-formula-source">
            <code>{latex}</code>
          </pre>
          <button type="button" onClick={() => void copyText(latex).then(setCopied)}>
            {t('copyLatexSource')}
          </button>
          {copied !== undefined ? (
            <p role="status">{copied ? t('copied') : t('formulaCopyFailed')}</p>
          ) : null}
        </Modal>
      ) : null}
    </div>
  )
})

export const InlineMath = memo(function InlineMath({ value }: { value: string }) {
  const { html, renderMode } = useMathHtml(value, true)
  const fitRef = useRef<HTMLSpanElement>(null)
  useMobileMathFit(fitRef, html, true)
  if (renderMode === 'fallback') {
    return <code className="ds-markdown-math-source">{html}</code>
  }
  return (
    <span
      ref={fitRef}
      className="katex ds-inline-math"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
})
