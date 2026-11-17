import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { appUrl } from '../../app/basePath.js'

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

export async function readPdfAttachment(blob: Blob, imageLimit: number, signal: AbortSignal) {
  const bytes = await blob.arrayBuffer()
  signal.throwIfAborted()
  const loading = openLocalPdf(bytes)
  let disposal: Promise<void> | undefined
  const dispose = () => (disposal ??= loading.destroy().catch(() => {}))
  const abort = () => void dispose()
  signal.addEventListener('abort', abort, { once: true })
  try {
    const pdf = await loading.promise
    const textPages: string[] = []
    const imagePages: { page: number; blob: Blob }[] = []
    let textLength = 0
    if (pdf.numPages > 100) {
      return { limit: true } as const
    }
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .trim()
      if (text) {
        textLength += text.length
        if (textLength > 60_000) {
          return { limit: true } as const
        }
        textPages.push(`[Page ${number}]\n${text}`)
      } else {
        if (imagePages.length >= imageLimit) {
          return { imageLimit: true } as const
        }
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
      page.cleanup()
    }
    return { text: textPages.join('\n\n'), images: imagePages } as const
  } catch (cause) {
    signal.throwIfAborted()
    throw cause
  } finally {
    signal.removeEventListener('abort', abort)
    await dispose()
  }
}
