import { useEffect, useRef, useState } from 'react'
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from 'pdfjs-dist/types/src/display/api.js'
import styles from './Tools.module.css'

export function LocalPdfPreview({ file }: { file: File }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previewRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (ready) {
      previewRef.current?.scrollIntoView({ block: 'start' })
    }
  }, [ready])

  useEffect(() => {
    let closed = false
    let loading: PDFDocumentLoadingTask | undefined
    void Promise.all([file.arrayBuffer(), import('../../services/chat/pdfAttachment.js')])
      .then(async ([bytes, { openLocalPdf }]) => {
        if (!closed) {
          loading = openLocalPdf(bytes)
          const document = await loading.promise
          if (!closed) {
            setPdf(document)
          }
        }
      })
      .catch(() => {
        if (!closed) {
          setFailed(true)
        }
      })
    return () => {
      closed = true
      void loading?.destroy().catch(() => {})
    }
  }, [file])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!pdf || !canvas) {
      return
    }

    let closed = false
    let rendering: RenderTask | undefined
    setReady(false)
    setFailed(false)
    void pdf
      .getPage(page)
      .then(async (pdfPage) => {
        if (closed) {
          return
        }
        const natural = pdfPage.getViewport({ scale: 1 })
        const viewport = pdfPage.getViewport({
          scale: Math.min(2, 1440 / Math.max(natural.width, natural.height)),
        })
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        rendering = pdfPage.render({ canvas, viewport, background: '#fff' })
        await rendering.promise
        if (!closed) {
          setReady(true)
        }
      })
      .catch(() => {
        if (!closed) {
          setFailed(true)
        }
      })
    return () => {
      closed = true
      rendering?.cancel()
      canvas.width = canvas.height = 0
    }
  }, [pdf, page])

  const goToPage = (number: number) => {
    setReady(false)
    setPage(number)
  }

  return (
    <section ref={previewRef} className={styles.localPdf} aria-label="PDF 页内预览">
      {pdf && pdf.numPages > 1 ? (
        <div className={styles.pdfPagination}>
          <button type="button" disabled={page === 1} onClick={() => goToPage(page - 1)}>
            上一页
          </button>
          <span role="status">
            第 {page} / {pdf.numPages} 页
          </span>
          <button type="button" disabled={page === pdf.numPages} onClick={() => goToPage(page + 1)}>
            下一页
          </button>
        </div>
      ) : null}
      {failed ? <p role="alert">此浏览器暂时无法页内预览，可以直接下载 PDF。</p> : null}
      {!ready && !failed ? <p role="status">正在加载 PDF 预览…</p> : null}
      <canvas
        key={page}
        ref={canvasRef}
        hidden={!ready}
        role="img"
        aria-label={`PDF 第 ${page} 页`}
      />
    </section>
  )
}
