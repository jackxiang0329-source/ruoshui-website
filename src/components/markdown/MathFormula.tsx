import { memo, useEffect, useMemo, useRef, useState } from 'react'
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
  const render = (id?: string) =>
    formula.renderMode === 'fallback' ? (
      <pre
        id={id}
        tabIndex={id ? -1 : undefined}
        className="ds-markdown-math ds-markdown-math-source"
      >
        {formula.html}
      </pre>
    ) : (
      <span id={id} tabIndex={id ? -1 : undefined} className="katex-display leqno ds-markdown-math">
        <span className="katex" dangerouslySetInnerHTML={{ __html: formula.html }} />
      </span>
    )
  if (!interactive) {
    return render(anchor)
  }
  return (
    <div className="ds-formula">
      {render(anchor)}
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
  if (renderMode === 'fallback') {
    return <code className="ds-markdown-math-source">{html}</code>
  }
  return <span className="katex" dangerouslySetInnerHTML={{ __html: html }}></span>
})
