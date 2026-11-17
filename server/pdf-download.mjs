import { maxPdfDownloadBytes } from '../src/services/pdfDownload.ts'

const maxRequest = maxPdfDownloadBytes + 8192
const noStore = { 'Cache-Control': 'private, no-store' }
const problem = (message, status) =>
  new Response(message, {
    status,
    headers: { ...noStore, 'Content-Type': 'text/plain; charset=utf-8' },
  })

export async function downloadPdf(request) {
  if (request.method !== 'POST') return problem('此入口需要提交本机生成的 PDF。', 405)
  const type = request.headers.get('Content-Type') ?? ''
  if (!type.toLowerCase().startsWith('multipart/form-data;') || !request.body)
    return problem('请求缺少 PDF。', 400)
  if (Number(request.headers.get('Content-Length')) > maxRequest)
    return problem('本站下载入口支持最大 16 MB 的 PDF。', 413)
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxRequest) {
        await reader.cancel().catch(() => {})
        return problem('本站下载入口支持最大 16 MB 的 PDF。', 413)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const parts = await new Response(new Blob(chunks), { headers: { 'Content-Type': type } })
    .formData()
    .catch(() => null)
  const file = parts?.get('pdf')
  if (
    !(file instanceof File) ||
    parts.getAll('pdf').length !== 1 ||
    file.size < 5 ||
    file.size > maxPdfDownloadBytes ||
    new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== '%PDF-'
  )
    return problem('此入口只接受有效的 PDF 文件。', 400)

  const name =
    file.name
      .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, '_')
      .slice(0, 150)
      .replace(/\.pdf$/i, '') + '.pdf'
  const encoded = encodeURIComponent(name.toWellFormed()).replace(
    /[!'()*]/g,
    (char) => '%' + char.charCodeAt(0).toString(16)
  )
  return new Response(file.stream(), {
    headers: {
      ...noStore,
      'Content-Type': 'application/pdf',
      'Content-Length': String(file.size),
      'Content-Disposition': `attachment; filename="document.pdf"; filename*=UTF-8''${encoded}`,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
