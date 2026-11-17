import { useEffect, useRef, useState } from 'react'
import type { SiglumCompiler } from '@siglum/engine/compiler'
import {
  latexFromReply,
  latexEngine,
  prepareLatexSource,
  type LatexEngine,
} from '../../services/markdown/latexExport.js'
import { cleanReplyForExport } from '../../services/markdown/replyExport.js'
import { printReply } from './printReply.js'
import { addToolFile, errorMessage, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

const example = String.raw`\documentclass{article}
\usepackage{amsmath}
\begin{document}
\[
\sum_{k=1}^n k = \frac{n(n+1)}{2}.
\]
\end{document}`

export const LatexTool = ({
  source: initialSource,
  filename,
  reply,
}: {
  source?: string
  filename?: string
  reply?: string
}) => {
  const [source, setSource] = useState(initialSource ?? example)
  const [draft, setDraft] = useState(() => (reply === undefined ? '' : cleanReplyForExport(reply)))
  const fromReply = reply !== undefined
  const activeText = fromReply ? draft : source
  const [main, setMain] = useState(filename ?? 'main.tex')
  const [engine, setEngine] = useState<'auto' | LatexEngine>('auto')
  const [extras, setExtras] = useState<File[]>([])
  const [pdf, setPdf] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [log, setLog] = useState('')
  const [busy, setBusy] = useState(false)
  const compiler = useRef<SiglumCompiler | null>(null)
  const run = useRef<AbortController | null>(null)
  const timeout = useRef<number | null>(null)
  const pdfUrl = useFileUrl(pdf)
  useEffect(
    () => () => {
      run.current?.abort()
      if (timeout.current !== null) {
        window.clearTimeout(timeout.current)
      }
      compiler.current?.unload()
    },
    []
  )

  const compile = async () => {
    if (run.current || !activeText.trim()) {
      return
    }
    const job = new AbortController()
    run.current = job
    setBusy(true)
    setError('')
    setLog('')
    setPdf(null)
    const timer = (timeout.current = window.setTimeout(() => {
      job.abort()
      compiler.current?.unload()
      compiler.current = null
      run.current = null
      setBusy(false)
      setError('编译超时。请检查文档、宏包或网络连接后重试。')
    }, 180000))
    try {
      const { createCompiler } = await import('./latexCompiler.js')
      const additionalFiles = Object.fromEntries(
        await Promise.all(
          extras.map(async (file) => [file.name, new Uint8Array(await file.arrayBuffer())] as const)
        )
      )
      if (job.signal.aborted) {
        return
      }
      const instance = (compiler.current ??= createCompiler())
      await instance.init()
      if (job.signal.aborted) {
        instance.unload()
        return
      }
      const document = fromReply ? latexFromReply(draft) : prepareLatexSource(source)
      const selectedEngine = engine === 'auto' ? latexEngine(document) : engine
      if (
        selectedEngine === 'pdflatex' &&
        /\\begin\{CJK\*?\}\{UTF8\}\{(?:gbsn|gkai|bsmi|bkai)\}/.test(document)
      ) {
        const fonts = await instance.ctanFetcher.fetchTexLivePackage('arphic')
        if (!fonts) {
          throw new Error('中文字体未能下载，请检查网络后重试。')
        }
      }
      if (job.signal.aborted) {
        return
      }
      const result = await instance.compile(document, {
        engine: selectedEngine,
        mainFile: main,
        additionalFiles,
        useCache: false,
      })
      if (job.signal.aborted) {
        return
      }
      setLog(result.log ?? '')
      if (!result.success || (result.exitCode ?? 0) !== 0) {
        setError(result.success ? 'TeX 报告了编译错误，请查看日志。' : result.error)
        return
      }
      setPdf(
        new File([result.pdf], main.replace(/\.tex$/i, '') + '.pdf', { type: 'application/pdf' })
      )
    } catch (error) {
      if (!job.signal.aborted) {
        setError(errorMessage(error))
        compiler.current?.unload()
        compiler.current = null
      }
    } finally {
      window.clearTimeout(timer)
      if (timeout.current === timer) {
        timeout.current = null
      }
      if (!job.signal.aborted) {
        run.current = null
        setBusy(false)
      }
    }
  }

  const editDraft = (value: string) => {
    setDraft(value)
    setPdf(null)
    setLog('')
    setError('')
  }

  return (
    <section className={styles.pane} aria-label="LaTeX 编译">
      {fromReply ? (
        <>
          <label>
            导出正文（Markdown）
            <textarea
              value={draft}
              className={styles.source}
              rows={12}
              spellCheck={false}
              disabled={busy}
              maxLength={1024 * 1024}
              onChange={(event) => editDraft(event.currentTarget.value)}
            />
          </label>
          <div className={styles.row}>
            <button
              type="button"
              disabled={busy || draft === reply}
              onClick={() => editDraft(reply)}
            >
              恢复原文
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => editDraft(cleanReplyForExport(reply))}
            >
              重新整理
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={styles.row}>
            <label>
              打开主文件
              <input
                type="file"
                accept=".tex"
                disabled={busy}
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0]
                  if (file && file.size <= 1024 * 1024) {
                    setSource(await file.text())
                    setMain(file.name)
                    setError('')
                  } else if (file) {
                    setError('主文件不能超过 1 MB。')
                  }
                }}
              />
            </label>
          </div>
          <label>
            编译引擎
            <select
              value={engine}
              disabled={busy}
              onChange={(event) => setEngine(event.target.value as 'auto' | LatexEngine)}
            >
              <option value="auto">自动</option>
              <option value="xelatex">XeLaTeX</option>
              <option value="pdflatex">pdfLaTeX</option>
            </select>
          </label>
          <label>
            LaTeX 源码
            <textarea
              value={source}
              className={styles.source}
              rows={10}
              spellCheck={false}
              disabled={busy}
              maxLength={1024 * 1024}
              onChange={(event) => setSource(event.currentTarget.value)}
            />
          </label>
          <label>
            添加项目依赖
            <input
              type="file"
              multiple
              disabled={busy}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? [])
                if (files.reduce((total, file) => total + file.size, 0) > 20 * 1024 * 1024) {
                  setExtras([])
                  setError('依赖文件合计不能超过 20 MB。')
                } else {
                  setExtras(files)
                  setError('')
                }
              }}
            />
          </label>
        </>
      )}
      <p>首次编译会下载引擎、宏包和所需字体。源码和附件留在浏览器里。</p>
      <div className={styles.row}>
        <button type="button" disabled={busy || !activeText.trim()} onClick={() => void compile()}>
          {busy ? '编译中…' : '编译 PDF'}
        </button>
        {fromReply ? (
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={() =>
              void printReply(draft).catch((cause: unknown) => setError(errorMessage(cause)))
            }
          >
            预览排版并另存为 PDF
          </button>
        ) : null}
        {pdfUrl && pdf ? (
          <>
            <a href={pdfUrl} target="_blank" rel="noreferrer">
              预览 PDF
            </a>
            <a href={pdfUrl} download={pdf.name}>
              下载 PDF
            </a>
            <button type="button" onClick={() => addToolFile(pdf)}>
              添加到聊天草稿
            </button>
          </>
        ) : null}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {log ? (
        <details>
          <summary>编译日志</summary>
          <pre className={styles.preview}>{log}</pre>
        </details>
      ) : null}
    </section>
  )
}
