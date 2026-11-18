import { useEffect, useRef, useState } from 'react'
import { maxPdfDownloadBytes } from '../../services/pdfDownload.js'
import { isLocalChat } from '../../app/basePath.js'
import { isAndroidShell } from '../../app/install.js'
import { useIsMobile, usePrimaryTouch } from '../../app/viewport.js'
import type { SiglumCompiler } from '@siglum/engine/compiler'
import {
  latexFromReply,
  latexEngine,
  prepareLatexSource,
  type LatexEngine,
} from '../../services/markdown/latexExport.js'
import {
  checkProjectPaths,
  checkReplyFormulas,
  isTemporaryLatexFailure,
  latexProblem,
  normalizeProjectFilename,
} from '../../services/markdown/latexPreflight.js'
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
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { IconPaperclipOutline16 } from '../base/icons.js'
import { LocalPdfPreview } from './LocalPdfPreview.js'
import { keepPdfOnDevice } from './localPdfDownload.js'
import { preparePdfHandoff } from './pdfHandoff.js'
import { submitPdfDownload } from './submitPdfDownload.js'
import { printReply } from './printReply.js'
import { addToolFile, errorMessage, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

function canSharePdf(file: File): boolean {
  try {
    return (
      !isAndroidShell() &&
      typeof navigator.share === 'function' &&
      navigator.canShare?.({ files: [file] }) === true
    )
  } catch {
    return false
  }
}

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
  const mobileLayout = useIsMobile()
  const touch = usePrimaryTouch()
  const mobile = mobileLayout || touch
  const [autoPolish, setAutoPolish] = useState(true)
  const [editorial, setEditorial] = useState('')
  const [organizeStatus, setOrganizeStatus] = useState('')
  const [beforeOrganize, setBeforeOrganize] = useState<string | null>(null)
  const polished = useRef<{ original: string; revised: string } | null>(null)
  const [main, setMain] = useState(filename ?? 'main.tex')
  const [engine, setEngine] = useState<'auto' | LatexEngine>('auto')
  const [extras, setExtras] = useState<File[]>([])
  const [pdf, setPdf] = useState<File | null>(null)
  const [showPdfPreview, setShowPdfPreview] = useState(false)
  const [layoutPreview, setLayoutPreview] = useState(false)
  const [layoutError, setLayoutError] = useState('')
  const embeddedPreview = useRef<AbortController | null>(null)
  const closeLayoutPreview = () => {
    embeddedPreview.current?.abort()
    embeddedPreview.current = null
    setLayoutPreview(false)
  }
  useEffect(() => () => embeddedPreview.current?.abort(), [])
  const [localPdf, setLocalPdf] = useState<{ file: File; open: string; download: string } | null>(
    null
  )
  const [shareError, setShareError] = useState('')
  const [sharing, setSharing] = useState(false)
  const [handoff, setHandoff] = useState<{ file: File; url?: string } | null>(null)
  const browserHandoff = handoff?.file === pdf ? handoff : null
  const browserDownloadUrl = browserHandoff?.url
  const pdfActions = useRef<HTMLDivElement>(null)
  const previewSection = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [log, setLog] = useState('')
  const [busy, setBusy] = useState(false)
  const [compileStatus, setCompileStatus] = useState('')
  const [compiledSource, setCompiledSource] = useState<File | null>(null)
  const sourceUrl = useFileUrl(compiledSource)
  const projectPath = (file: File) =>
    file.webkitRelativePath.split('/').slice(1).join('/') || file.name

  const clearCompileResult = () => {
    setLog('')
    setPdf(null)
    setShowPdfPreview(false)
    setShareError('')
    setHandoff(null)
    setError('')
    setCompileStatus('')
    setCompiledSource(null)
  }

  const selectExtras = (files: File[]) => {
    clearCompileResult()
    if (files.reduce((total, file) => total + file.size, 0) > 20 * 1024 * 1024) {
      setError('依赖文件合计不能超过 20 MB。')
      return
    }
    setExtras(files)
  }
  const preparePdf = async (signal: AbortSignal) => {
    if (!fromReply || !autoPolish) {
      return activeText
    }
    if (polished.current?.original === draft) {
      return polished.current.revised
    }
    setEditorial('正在使用当前模型润色正文…')
    const deadline = new AbortController()
    const timer = window.setTimeout(() => deadline.abort(), mobile ? 15000 : 55000)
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
    if (mobile) {
      setLayoutError('')
      setLayoutPreview(true)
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
  const compilerUsesSite = useRef(false)
  const run = useRef<AbortController | null>(null)
  const timeout = useRef<number | null>(null)
  const pdfUrl = useFileUrl(pdf)
  const localLinks = localPdf?.file === pdf ? localPdf : null

  useEffect(() => {
    if (!pdf || !mobile) {
      return
    }
    let active = true
    void keepPdfOnDevice(pdf)
      .then((links) => {
        if (active && links) {
          setLocalPdf({ file: pdf, ...links })
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [pdf, mobile])

  useEffect(() => {
    if (mobile && pdfUrl) {
      pdfActions.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [mobile, pdfUrl])

  useEffect(() => {
    if (showPdfPreview) {
      previewSection.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [showPdfPreview])

  const sharePdf = async (file: File) => {
    setSharing(true)
    setShareError('')
    try {
      await navigator.share({ files: [file] })
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) {
        setShareError('系统未能接收 PDF，请在「其他保存方式」中选择下载方式。')
      }
    } finally {
      setSharing(false)
    }
  }

  const createBrowserLink = async (file: File) => {
    setShareError('')
    setHandoff({ file })
    try {
      const url = await preparePdfHandoff(file)
      setHandoff((current) => (current?.file === file ? { file, url } : current))
    } catch (cause) {
      setHandoff((current) => (current?.file === file ? null : current))
      setShareError(errorMessage(cause))
    }
  }

  const copyBrowserLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setShareError('已复制，请在 Safari 或 Chrome 中打开。')
    } catch {
      setShareError('复制失败，请长按上面的链接并拷贝链接。')
    }
  }

  const pdfSaveControls =
    pdf && pdfUrl ? (
      mobile ? (
        <div className={styles.pdfMobileSave}>
          {canSharePdf(pdf) ? (
            <button
              type="button"
              className={styles.compileAction}
              disabled={sharing}
              onClick={() => void sharePdf(pdf)}
            >
              <IconExportDocument16 />
              保存到手机
            </button>
          ) : (
            <a
              href={localLinks?.download ?? pdfUrl}
              className={styles.documentAction}
              download={localLinks ? undefined : pdf.name}
              onClick={() =>
                setShareError('已发起本机保存。若未显示系统保存界面，请展开「其他保存方式」。')
              }
            >
              <IconExportDocument16 />
              保存到手机
            </a>
          )}
          <details>
            <summary>其他保存方式</summary>
            <div className={styles.pdfSaveAlternatives}>
              {canSharePdf(pdf) ? (
                <a
                  href={localLinks?.download ?? pdfUrl}
                  download={localLinks ? undefined : pdf.name}
                  onClick={() =>
                    setShareError(
                      isLocalChat
                        ? '已发起本机下载。'
                        : '已发起下载。如果手机没有响应，可使用本站转发下载。'
                    )
                  }
                >
                  本机下载 PDF
                </a>
              ) : null}
              {localLinks ? (
                <a href={localLinks.open} target="_blank" rel="noreferrer">
                  打开 PDF 原件
                </a>
              ) : null}
              {__PRIVATE_CHAT__ && !isLocalChat && pdf.size <= maxPdfDownloadBytes ? (
                <div className={styles.pdfSaveAlternatives}>
                  {browserDownloadUrl ? (
                    <>
                      <a href={browserDownloadUrl} target="_blank" rel="noopener noreferrer">
                        打开浏览器下载页
                      </a>
                      <button
                        type="button"
                        onClick={() => void copyBrowserLink(browserDownloadUrl)}
                      >
                        复制下载链接
                      </button>
                      <small>请在 10 分钟内使用此链接。</small>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={styles.compileAction}
                        disabled={browserHandoff !== null}
                        onClick={() => void createBrowserLink(pdf)}
                      >
                        {browserHandoff ? '正在生成下载链接…' : '生成浏览器下载链接'}
                      </button>
                      <small>开启后，本站临时接收并缓存加密后的 PDF。</small>
                    </>
                  )}
                </div>
              ) : null}
              {__PRIVATE_CHAT__ && !isLocalChat && pdf.size <= maxPdfDownloadBytes ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        submitPdfDownload(pdf)
                        setShareError('已向本站发起下载，请查看系统下载提示。')
                      } catch {
                        setShareError('浏览器未能提交 PDF，可用系统分享保存。')
                      }
                    }}
                  >
                    通过本站下载 PDF
                  </button>
                  <small>
                    仅在点击后发送本次生成的 PDF，本站即时返回文件，请求完成后释放数据。
                  </small>
                </>
              ) : null}
            </div>
          </details>
        </div>
      ) : (
        <a href={pdfUrl} className={styles.documentAction} download={pdf.name}>
          <IconExportDocument16 />
          下载 PDF
        </a>
      )
    ) : null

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

  const stopCompile = (message: string) => {
    if (timeout.current !== null) {
      window.clearTimeout(timeout.current)
      timeout.current = null
    }
    run.current?.abort()
    run.current = null
    compiler.current?.unload()
    compiler.current = null
    setBusy(false)
    setCompileStatus('')
    setError(message)
  }

  const compile = async () => {
    if (run.current || !activeText.trim()) {
      return
    }
    clearCompileResult()
    const job = new AbortController()
    run.current = job
    setBusy(true)
    setCompileStatus('正在检查稿件和项目文件…')

    const reportError = (message: string) => {
      setError(fromReply ? message + ' 可用「预览排版并另存为 PDF」打开浏览器排版。' : message)
    }
    const timer = (timeout.current = window.setTimeout(() => {
      if (run.current === job) {
        stopCompile(
          fromReply
            ? '编译超时。可以使用「预览排版并另存为 PDF」。'
            : '编译超时。请检查网络或查看编译日志。'
        )
      }
    }, 240000))
    try {
      const mainFile = normalizeProjectFilename(main)
      const paths = checkProjectPaths(mainFile, extras.map(projectPath))
      const createDocument = (input: string) =>
        fromReply ? latexFromReply(input, template) : prepareLatexSource(input)
      const rememberSource = (document: string) =>
        setCompiledSource(
          new File([document], mainFile.split('/').at(-1) || 'document.tex', {
            type: 'application/x-tex',
          })
        )

      const problems = fromReply ? checkReplyFormulas(draft) : []
      if (problems.length) {
        rememberSource(createDocument(draft))
        setLog(problems.join('\n'))
        reportError(problems[0])
        return
      }
      let input = await preparePdf(job.signal)
      job.signal.throwIfAborted()
      const { createCompiler, compileLatex } = await import('./latexCompiler.js')
      const additionalFiles = Object.fromEntries(
        await Promise.all(
          extras.map(
            async (file, index) => [paths[index], new Uint8Array(await file.arrayBuffer())] as const
          )
        )
      )
      job.signal.throwIfAborted()

      let viaSite = compiler.current ? compilerUsesSite.current : mobile && !isLocalChat
      const attempt = async (document: string) => {
        rememberSource(document)
        if (engine === 'auto' && /^%\s*!\s*tex\s+program\s*=\s*lualatex\b/im.test(document)) {
          return {
            success: false as const,
            error: '此源码声明使用 LuaLaTeX。可下载源码使用相应引擎编译。',
            log: undefined,
          }
        }
        try {
          if (!compiler.current) {
            compilerUsesSite.current = viaSite
            compiler.current = createCompiler(viaSite)
          }
          const deadline = AbortSignal.timeout(mobile ? 72000 : 100000)
          const signal = AbortSignal.any([job.signal, deadline])
          const interrupted = new Promise<never>((_, reject) =>
            signal.addEventListener(
              'abort',
              () => reject(new Error('编译资源连接超时（timeout）')),
              { once: true }
            )
          )
          return await Promise.race([
            compileLatex(
              compiler.current,
              document,
              engine === 'auto' ? latexEngine(document) : engine,
              mainFile,
              additionalFiles,
              signal
            ),
            interrupted,
          ])
        } catch (cause) {
          job.signal.throwIfAborted()
          compiler.current?.unload()
          compiler.current = null
          return { success: false as const, error: errorMessage(cause), log: undefined }
        }
      }

      setCompileStatus('正在编译 PDF…')
      let result = await attempt(createDocument(input))
      job.signal.throwIfAborted()
      if (!result.success && isTemporaryLatexFailure(result.error)) {
        setCompileStatus('编译资源暂时不可用，正在切换备用连接…')
        viaSite = !viaSite
        compiler.current?.unload()
        compiler.current = null
        result = await attempt(createDocument(input))
        job.signal.throwIfAborted()
      }
      if (!result.success && !isTemporaryLatexFailure(result.error) && input !== activeText) {
        setEditorial('润色稿编译失败，正在用原稿重新编译…')
        input = activeText
        result = await attempt(createDocument(input))
        job.signal.throwIfAborted()
        polished.current = null
        setEditorial(result.success ? 'PDF 已使用润色前的原稿。' : '原稿也未能通过编译。')
      }
      setLog(result.log ?? '')
      if (!result.success) {
        reportError(latexProblem(result.error, result.log ?? ''))
        return
      }
      setPdf(
        new File([result.pdf], main.replace(/\.tex$/i, '') + '.pdf', { type: 'application/pdf' })
      )
      setCompileStatus(
        /Missing character:/i.test(result.log ?? '')
          ? 'PDF 已生成，TeX 报告部分字体缺字。可展开日志检查，或使用浏览器排版。'
          : 'PDF 已生成。'
      )
    } catch (error) {
      if (!job.signal.aborted) {
        reportError(errorMessage(error))
      }
    } finally {
      window.clearTimeout(timer)
      if (timeout.current === timer) {
        timeout.current = null
      }
      if (run.current === job) {
        if (mobile) {
          compiler.current?.unload()
          compiler.current = null
        }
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
    clearCompileResult()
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
                clearCompileResult()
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
                  clearCompileResult()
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
                    clearCompileResult()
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
              onChange={(event) => {
                setEngine(event.target.value as 'auto' | LatexEngine)
                clearCompileResult()
              }}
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
              onChange={(event) => {
                setSource(event.currentTarget.value)
                clearCompileResult()
              }}
            />
          </label>
          <div className={styles.row}>
            <label>
              添加项目依赖
              <input
                type="file"
                multiple
                disabled={busy}
                onChange={(event) => selectExtras(Array.from(event.currentTarget.files ?? []))}
              />
            </label>
            <label>
              添加依赖目录
              <input
                type="file"
                ref={(input) => input?.setAttribute('webkitdirectory', '')}
                disabled={busy}
                onChange={(event) =>
                  selectExtras(
                    Array.from(event.currentTarget.files ?? []).filter(
                      (file) => projectPath(file) !== main
                    )
                  )
                }
              />
            </label>
          </div>
          {extras.length ? <p>已添加 {extras.length} 个项目依赖。</p> : null}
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
        {busy && timeout.current !== null ? (
          <button type="button" onClick={() => stopCompile('已取消本次编译。')}>
            取消编译
          </button>
        ) : null}
        {sourceUrl && compiledSource && !busy ? (
          <a href={sourceUrl} className={styles.documentAction} download={compiledSource.name}>
            <IconTextDocument16 />
            下载 LaTeX 源码
          </a>
        ) : null}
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
      </div>
      {pdfUrl && pdf ? (
        <div ref={pdfActions} className={styles.pdfResult}>
          <div className={styles.row} aria-label="PDF 文件操作">
            {pdfSaveControls}
            {mobile ? (
              <button
                type="button"
                className={styles.documentAction}
                aria-expanded={showPdfPreview}
                onClick={() => setShowPdfPreview(!showPdfPreview)}
              >
                <IconPreviewDocument16 />
                {showPdfPreview ? '收起预览' : '预览 PDF'}
              </button>
            ) : (
              <a href={pdfUrl} className={styles.documentAction} target="_blank" rel="noreferrer">
                <IconPreviewDocument16 />
                预览 PDF
              </a>
            )}
            <button
              type="button"
              className={styles.documentAction}
              onClick={() => addToolFile(pdf)}
            >
              <IconPaperclipOutline16 />
              添加到聊天草稿
            </button>
          </div>
          {shareError ? <p role="status">{shareError}</p> : null}
          {showPdfPreview ? (
            <div ref={previewSection}>
              <LocalPdfPreview file={pdf} />
            </div>
          ) : null}
        </div>
      ) : null}
      {layoutPreview ? (
        <Modal
          title="排版预览"
          closable
          className={styles.layoutPreviewDialog}
          mainClassName={styles.layoutPreviewMain}
          onClose={closeLayoutPreview}
          footer={
            pdfSaveControls ?? (
              <Button variant="outlined" disabled={busy} onClick={() => void compile()}>
                {busy ? '正在生成 PDF…' : '生成可保存的 PDF'}
              </Button>
            )
          }
        >
          {layoutError || error ? <p role="alert">{layoutError || error}</p> : null}
          {busy && compileStatus ? <p role="status">{compileStatus}</p> : null}
          {shareError ? <p role="status">{shareError}</p> : null}
          <iframe
            title="题解排版"
            className={styles.layoutPreviewFrame}
            srcDoc='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body data-print-preview></body></html>'
            onLoad={(event) => {
              const view = event.currentTarget.contentWindow
              if (!view || embeddedPreview.current) {
                return
              }
              const job = new AbortController()
              embeddedPreview.current = job
              void printReply(template, () => preparePdf(job.signal), {
                window: view,
                initial: draft,
                signal: job.signal,
              }).catch((cause) => {
                if (!job.signal.aborted) {
                  setLayoutError(errorMessage(cause))
                }
              })
            }}
          />
        </Modal>
      ) : null}
      {compileStatus && (busy || !error) ? <p role="status">{compileStatus}</p> : null}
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
