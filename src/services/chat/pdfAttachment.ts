import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { appUrl } from '../../app/basePath.js'
import { MAX_PDF_PAGES, MODEL_PDF_TEXT_CHARACTERS } from '../attachmentLimits.js'

const pdfAssets = new URL(appUrl('static/pdf/'), location.href)
GlobalWorkerOptions.workerSrc = new URL('pdf.worker.mjs', pdfAssets).href

export function openLocalPdf(bytes: ArrayBuffer) {
  return getDocument({
    data: bytes,
    cMapUrl: new URL('cmaps/', pdfAssets).href,
    iccUrl: new URL('iccs/', pdfAssets).href,
    standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href,
    wasmUrl: new URL('wasm/', pdfAssets).href,
    enableXfa: false,
    maxImageSize: 24_000_000,
  })
}

async function withLocalPdf<T>(
  blob: Blob,
  signal: AbortSignal | undefined,
  read: (pdf: Awaited<ReturnType<typeof openLocalPdf>['promise']>) => T | Promise<T>
): Promise<T> {
  signal?.throwIfAborted()
  const bytes = await blob.arrayBuffer()
  signal?.throwIfAborted()
  const loading = openLocalPdf(bytes)
  let disposal: Promise<void> | undefined
  const dispose = () => (disposal ??= loading.destroy().catch(() => {}))
  const abort = () => void dispose()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    return await read(await loading.promise)
  } catch (cause) {
    signal?.throwIfAborted()
    throw cause
  } finally {
    signal?.removeEventListener('abort', abort)
    await dispose()
  }
}

export function readPdfPageCount(blob: Blob, signal?: AbortSignal) {
  return withLocalPdf(blob, signal, (pdf) => pdf.numPages)
}

export async function readPdfAttachment(blob: Blob, imageLimit: number, signal: AbortSignal) {
  return withLocalPdf(blob, signal, async (pdf) => {
    const textPages: string[] = []
    const textPageNumbers: number[] = []
    const imagePages: { page: number; blob: Blob }[] = []
    let textRemaining = MODEL_PDF_TEXT_CHARACTERS
    let truncatedText = false
    if (pdf.numPages > MAX_PDF_PAGES) {
      return { pageLimit: pdf.numPages } as const
    }
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(number)
      try {
        const content = await page.getTextContent()
        const text = content.items
          .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
          .join('')
          .trim()
        if (text) {
          const pageText = text.slice(0, textRemaining)
          if (pageText) {
            textPages.push('[Page ' + number + ']\n' + pageText)
            textPageNumbers.push(number)
          }
          textRemaining -= pageText.length
          if (pageText.length < text.length) {
            truncatedText = true
            break
          }
        } else if (imagePages.length < imageLimit) {
          const native = page.getViewport({ scale: 1 })
          const scale = Math.min(1600 / Math.max(native.width, native.height), 3)
          const viewport = page.getViewport({ scale })
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.ceil(viewport.width))
          canvas.height = Math.max(1, Math.ceil(viewport.height))
          try {
            await page.render({ canvas, viewport, background: '#fff' }).promise
            const rendered = await new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (value) => (value ? resolve(value) : reject(new Error('PDF rasterization failed'))),
                'image/jpeg',
                0.88
              )
            })
            imagePages.push({ page: number, blob: rendered })
          } finally {
            canvas.width = canvas.height = 0
          }
        }
      } finally {
        page.cleanup()
      }
    }
    return {
      text: textPages.join('\n\n'),
      textPageCount: textPages.length,
      textPageNumbers,
      totalPages: pdf.numPages,
      truncatedText,
      images: imagePages,
    } as const
  })
}
