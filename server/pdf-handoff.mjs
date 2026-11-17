import { maxPdfDownloadBytes } from '../src/services/pdfDownload.ts'

const ttlSeconds = 600
const maxSize = maxPdfDownloadBytes + 2048
const item = /^\/file-transfer\/([a-f0-9]{48})(\/payload)?$/
const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const status = (message, code) =>
  Response.json({ error: { message } }, { status: code, headers: noStore })
const cacheKey = (url, id) => new Request(new URL('/__sqrs-pdf-cipher/' + id, url.origin))

export async function createPdfHandoff(request, url) {
  if (request.method !== 'POST') return status('Method not allowed', 405)
  if (request.headers.get('Content-Type') !== 'application/octet-stream' || !request.body)
    return status('缺少加密文件。', 400)
  if (Number(request.headers.get('Content-Length')) > maxSize)
    return status('PDF 超过 16 MB。', 413)
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxSize) {
        await reader.cancel().catch(() => {})
        return status('PDF 超过 16 MB。', 413)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  if (size < 35) return status('缺少加密文件。', 400)
  const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
  const key = cacheKey(url, id)
  const expires = Date.now() + ttlSeconds * 1000
  try {
    await caches.default.put(
      key,
      new Response(new Blob(chunks), {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(size),
          'Cache-Control': 'public, max-age=' + ttlSeconds,
          'X-Transfer-Expiry': String(expires),
        },
      })
    )
    const cached = await caches.default.match(key)
    if (!cached) return status('短时缓存暂不可用，请使用其他保存方式。', 503)
    await cached.body?.cancel().catch(() => {})
    return Response.json({ id, expires }, { headers: noStore })
  } catch {
    return status('未能生成浏览器下载链接。', 503)
  }
}

export async function handleFileTransfer(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return status('Method not allowed', 405)
  if (['/file-transfer/download.js', '/file-transfer/download.css'].includes(url.pathname))
    return env.ASSETS.fetch(request)
  const match = item.exec(url.pathname)
  if (!match) return status('页面不存在。', 404)
  if (match[2]) {
    const file = await caches.default.match(cacheKey(url, match[1]))
    if (!file || Number(file.headers.get('X-Transfer-Expiry')) <= Date.now())
      return status('链接已过期或当前网络未能取到文件，请回到对话生成新链接。', 404)
    return new Response(request.method === 'HEAD' ? null : file.body, {
      headers: { ...noStore, 'Content-Type': 'application/octet-stream' },
    })
  }
  const page = await env.ASSETS.fetch(new Request(new URL('/file-transfer/', url.origin), request))
  const headers = new Headers({
    ...noStore,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy':
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  })
  return new Response(page.body, { status: page.status, headers })
}
