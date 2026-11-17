import { useEffect, useRef, useState } from 'react'
import type { SiglumCompiler } from '@siglum/engine/compiler'
import {
  latexFromReply,
  latexEngine,
  prepareLatexSource,
  type LatexEngine,
} from '../../services/markdown/latexExport.js'
import { latexTemplates, type LatexTemplate } from '../../services/markdown/latexTemplates.js'
import { plainReplyText } from '../../services/markdown/plainReplyText.js'
import { cleanReplyForExport } from '../../services/markdown/replyExport.js'
import {
  IconExportDocument16,
  IconOrganizeDocument16,
  IconPreviewDocument16,
  IconRestoreDocument16,
  IconTextDocument16,
  IconTypesetDocument16,
} from '../base/documentIcons.js'
import { IconPaperclipOutline16 } from '../base/icons.js'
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
  const [template, setTemplate] = useState<LatexTemplate>('book')
  const [autoPolish, setAutoPolish] = useState(true)
  const [editorial, setEditorial] = useState('')
  const [organizeStatus, setOrganizeStatus] = useState('')
  const [beforeOrganize, setBeforeOrganize] = useState<string | null>(null)
  const polished = useRef<{ original: string; revised: string } | null>(null)
  const [main, setMain] = useState(filename ?? 'main.tex')
  const [engine, setEngine] = useState<'auto' | LatexEngine>('auto')
  const [extras, setExtras] = useState<File[]>([])
  const [pdf, setPdf] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [log, setLog] = useState('')
  const [busy, setBusy] = useState(false)
  const preparePdf = async (signal: AbortSignal) => {
    if (!fromReply || !autoPolish) {
      return activeText
    }
    if (polished.current?.original === draft) {
      return polished.current.revised
    }
    setEditorial('正在使用当前模型润色正文…')
    const deadline = new AbortController()
    const timer = window.setTimeout(() => deadline.abort(), 55000)
    const cancel = () => deadline.abort()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      const { polishReply } = await import('../../services/markdown/polishReply.js')
      deadline.signal.throwIfAborted()
      const result = await polishReply(draft, deadline.signal)
      signal.throwIfAborted()
      if (result.available) {
        polished.current = { original: draft, revised: result.markdown }
        setEditorial(
          result.revised ? `AI 已润色 ${result.revised} 段正文。` : '已检查正文，保留原稿。'
        )
        return result.markdown
      }
    } catch {
      signal.throwIfAborted()
    } finally {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    setEditorial('AI 润色暂不可用，本次使用原稿。')
    return draft
  }

  const previewPdf = async () => {
    if (run.current || !draft.trim()) {
      return
    }
    const job = new AbortController()
    run.current = job
    setBusy(true)
    setError('')
    try {
      await printReply(template, () => preparePdf(job.signal))
    } catch (cause) {
      if (!job.signal.aborted) {
        setError(errorMessage(cause))
      }
    } finally {
      if (!job.signal.aborted) {
        run.current = null
        setBusy(false)
      }
    }
  }

  const downloadText = () => {
    const output = plainReplyText(draft)
    if (!output) {
      return
    }
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', output, '\n'], { type: 'text/plain;charset=utf-8' })
    )
    const link = window.document.createElement('a')
    link.href = url
    link.download = main.replace(/\.tex$/i, '') + '.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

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
    const reportError = (message: string) => {
      setError(fromReply ? message + ' 可用「预览排版并另存为 PDF」打开浏览器排版。' : message)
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
      reportError('编译超时。请检查文档、宏包或网络连接后重试。')
    }, 180000))
    try {
      const input = await preparePdf(job.signal)
      job.signal.throwIfAborted()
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
      const document = fromReply ? latexFromReply(input, template) : prepareLatexSource(input)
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
        reportError(result.success ? 'TeX 报告了编译错误，请查看日志。' : result.error)
        return
      }
      setPdf(
        new File([result.pdf], main.replace(/\.tex$/i, '') + '.pdf', { type: 'application/pdf' })
      )
    } catch (error) {
      if (!job.signal.aborted) {
        reportError(errorMessage(error))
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
    setOrganizeStatus('')
    setBeforeOrganize(null)
    setEditorial('')
    polished.current = null
    setPdf(null)
    setLog('')
    setError('')
  }

  const organizeDraft = () => {
    const cleaned = cleanReplyForExport(draft)
    if (cleaned === draft) {
      setOrganizeStatus('已检查当前正文，没有需要清理的内容。')
      return
    }
    editDraft(cleaned)
    setBeforeOrganize(draft)
    setOrganizeStatus(
      cleaned ? '已整理当前正文，请核对后导出。' : '整理后没有剩余正文，可撤销本次整理。'
    )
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
              className={styles.organizeAction}
              disabled={busy || !draft.trim()}
              onClick={organizeDraft}
            >
              <IconOrganizeDocument16 />
              重新整理
            </button>
            <button
              type="button"
              className={styles.documentAction}
              disabled={busy || draft === reply}
              onClick={() => {
                editDraft(reply)
                setOrganizeStatus('已恢复回复原文。')
              }}
            >
              <IconRestoreDocument16 />
              恢复原文
            </button>
            <button
              type="button"
              className={styles.documentAction}
              disabled={busy || !draft.trim()}
              onClick={downloadText}
            >
              <IconTextDocument16 />
              下载纯文本（.txt）
            </button>
          </div>
          <div className={styles.organizeFeedback}>
            <p role="status">{organizeStatus}</p>
            {beforeOrganize !== null ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  editDraft(beforeOrganize)
                  setOrganizeStatus('已撤销本次整理。')
                }}
              >
                撤销整理
              </button>
            ) : null}
          </div>
          <label>
            LaTeX / PDF 版式
            <select
              value={template}
              disabled={busy}
              onChange={(event) => {
                setTemplate(event.currentTarget.value as LatexTemplate)
                setPdf(null)
                setLog('')
                setError('')
              }}
            >
              {Object.entries(latexTemplates).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.row}>
            <label className={styles.checkbox}>
              <input
                type="checkbox"
                checked={autoPolish}
                disabled={busy}
                onChange={(event) => {
                  setAutoPolish(event.currentTarget.checked)
                  setEditorial('')
                  polished.current = null
                  setPdf(null)
                }}
              />
              生成 PDF 前用当前模型润色正文
            </label>
          </div>
          {editorial ? <p role="status">{editorial}</p> : null}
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
      <p>
        首次编译会下载引擎、宏包和所需字体。
        {fromReply
          ? '启用润色时，仅将筛选出的说明段落发送给当前模型。'
          : '源码和附件留在浏览器里。'}
      </p>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.compileAction}
          disabled={busy || !activeText.trim()}
          onClick={() => void compile()}
        >
          <IconTypesetDocument16 />
          {busy ? '处理中…' : '编译 PDF'}
        </button>
        {fromReply ? (
          <button
            type="button"
            className={styles.documentAction}
            disabled={busy || !draft.trim()}
            onClick={() => void previewPdf()}
          >
            <IconPreviewDocument16 />
            预览排版并另存为 PDF
          </button>
        ) : null}
        {pdfUrl && pdf ? (
          <>
            <a href={pdfUrl} className={styles.documentAction} target="_blank" rel="noreferrer">
              <IconPreviewDocument16 />
              预览 PDF
            </a>
            <a href={pdfUrl} className={styles.documentAction} download={pdf.name}>
              <IconExportDocument16 />
              下载 PDF
            </a>
            <button
              type="button"
              className={styles.documentAction}
              onClick={() => addToolFile(pdf)}
            >
              <IconPaperclipOutline16 />
              添加到聊天草稿
            </button>
          </>
        ) : null}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {log ? (
        <details open={Boolean(error)}>
          <summary>编译日志</summary>
          <pre className={styles.preview}>{log}</pre>
        </details>
      ) : null}
    </section>
  )
}
