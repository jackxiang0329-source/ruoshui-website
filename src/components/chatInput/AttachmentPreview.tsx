import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { ApiError } from '../../services/api/client.js'
import {
  previewDraftAttachments,
  recognizePreviewImages,
  type AttachmentReadPreview,
} from '../../services/chat/store.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import styles from './ChatInput.module.css'

export function AttachmentPreview({
  sessionId,
  route,
  allowReading,
  onClose,
}: {
  sessionId: string | null
  route: string
  allowReading: boolean
  onClose: () => void
}) {
  const t = useTranslate()
  const [files, setFiles] = useState<AttachmentReadPreview[]>([])
  const [status, setStatus] = useState<'reading' | 'ready' | 'error'>('reading')
  const [error, setError] = useState('')
  const [ocr, setOcr] = useState<{
    id: string
    state: 'reading' | 'error' | 'done'
    text?: string
  }>()
  const ocrTask = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void previewDraftAttachments(sessionId, route, controller.signal, (file) => {
      if (!controller.signal.aborted) {
        setFiles((current) => [...current, file])
      }
    }).then(
      () => {
        if (!controller.signal.aborted) {
          setStatus('ready')
        }
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setStatus('error')
          setError(reason instanceof ApiError ? reason.message : '')
        }
      }
    )
    return () => {
      controller.abort()
      ocrTask.current?.abort()
    }
  }, [sessionId, route])

  const recognize = async (file: AttachmentReadPreview) => {
    if (ocrTask.current || !route || !allowReading) {
      return
    }
    const controller = new AbortController()
    ocrTask.current = controller
    const timer = setTimeout(() => controller.abort('timeout'), 90000)
    setOcr({ id: file.id, state: 'reading' })
    try {
      const text = await recognizePreviewImages(route, file.images, controller.signal)
      controller.signal.throwIfAborted()
      setOcr({ id: file.id, state: text ? 'done' : 'error', text })
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        setOcr({ id: file.id, state: 'error' })
      }
    } finally {
      clearTimeout(timer)
      ocrTask.current = null
    }
  }

  const missingPages = (file: AttachmentReadPreview) => {
    const present = new Set([...file.textPages, ...file.scanPages])
    const ranges: string[] = []
    let start = 0
    const total = file.pdf?.total ?? 0
    for (let page = 1; page <= total + 1; page++) {
      if (page <= total && !present.has(page)) {
        start ||= page
      } else if (start) {
        ranges.push(start === page - 1 ? String(start) : start + '–' + (page - 1))
        start = 0
      }
    }
    return ranges.join(', ')
  }

  return (
    <Modal
      title={t('attachmentPreviewTitle')}
      className={styles.previewDialog}
      mainClassName={styles.previewBody}
      closable
      onClose={onClose}
    >
      <p>{t(allowReading ? 'attachmentPreviewLocal' : 'attachmentPreviewReadingOff')}</p>
      {status === 'reading' ? <p role="status">{t('attachmentPreviewPreparing')}</p> : null}
      {status === 'error' ? <p role="alert">{error || t('attachmentPreviewFailed')}</p> : null}
      {files.map((file) => (
        <section key={file.id} className={styles.previewSection}>
          <h3>{file.name}</h3>
          {file.pdf ? (
            <p>
              {file.native
                ? t('attachmentPreviewOriginal', file.pdf)
                : t('attachmentPreviewPageBreakdown', {
                    total: file.pdf.total,
                    text: file.textPages.length,
                    images: file.scanPages.length,
                    missing: file.pdf.total - file.pdf.sent,
                  })}
              {file.pdf.mode === 'truncated' ? ' ' + t('attachmentPreviewPdfTruncated') : null}
            </p>
          ) : null}
          {file.textPages.length ? (
            <p>{t('attachmentPreviewTextPages', { pages: file.textPages.join(', ') })}</p>
          ) : null}
          {file.scanPages.length ? (
            <p>{t('attachmentPreviewScanPages', { pages: file.scanPages.join(', ') })}</p>
          ) : null}
          {file.pdf && !file.native && file.pdf.sent < file.pdf.total ? (
            <p>{t('attachmentPreviewMissingPages', { pages: missingPages(file) })}</p>
          ) : null}
          {file.text ? (
            <details open={files.length === 1 || undefined}>
              <summary>{t('attachmentPreviewText')}</summary>
              <pre tabIndex={0}>{file.text.slice(0, 20000)}</pre>
              {file.text.length > 20000 ? <p>{t('attachmentPreviewTextClipped')}</p> : null}
            </details>
          ) : file.native && !file.pdf ? (
            <p>{t('attachmentPreviewOriginalFile')}</p>
          ) : !file.images.length ? (
            <p>{t('attachmentPreviewNoText')}</p>
          ) : null}
          {file.images.length ? (
            <>
              <p>{t('attachmentPreviewOcrHint')}</p>
              {allowReading && route ? (
                <Button
                  variant="outlined"
                  size="s"
                  disabled={status !== 'ready' || ocr?.state === 'reading'}
                  onClick={() => void recognize(file)}
                >
                  {t('attachmentPreviewOcr')}
                </Button>
              ) : null}
              {ocr?.id === file.id && ocr.state === 'reading' ? (
                <p role="status">{t('attachmentPreviewOcrReading')}</p>
              ) : null}
              {ocr?.id === file.id && ocr.state === 'error' ? (
                <p role="alert">{t('attachmentPreviewOcrFailed')}</p>
              ) : null}
              {ocr?.id === file.id && ocr.state === 'done' ? (
                <pre tabIndex={0}>{ocr.text}</pre>
              ) : null}
            </>
          ) : null}
        </section>
      ))}
    </Modal>
  )
}
