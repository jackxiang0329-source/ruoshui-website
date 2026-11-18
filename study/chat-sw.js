self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('ruoshui-chat-shell:/chat/:')) await caches.delete(key)
      }
      await self.clients.claim()
    })()
  )
})

async function localPdf(request, url) {
  const mode = url.pathname.split('/').at(-1)
  url.pathname = url.pathname.replace(/\/(open|download)$/, '/open')
  url.search = ''
  const cacheName = url.pathname.startsWith('/chat/local/')
    ? 'sqrs-guest-pdf-v1'
    : 'sqrs-local-pdf-v1'
  const cache = await caches.open(cacheName)
  const file = await cache.match(url.href)
  if (!file || Date.now() - Number(file.headers.get('X-Local-Created')) > 86400000) {
    return new Response('PDF is no longer available on this device', { status: 404 })
  }
  const storedSize = file.headers.get('X-Local-Size')
  const original = storedSize === null ? await file.blob() : null
  const size = original?.size ?? Number(storedSize)
  const headers = new Headers({
    'Content-Type': 'application/pdf',
    'Content-Length': String(size),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition':
      (mode === 'download' ? 'attachment' : 'inline') +
      '; filename="document.pdf"; filename*=UTF-8\'\'' +
      (file.headers.get('X-Local-Filename') ?? 'document.pdf'),
  })
  if (request.method === 'HEAD') return new Response(null, { headers })
  const range = request.headers.get('Range')
  if (!range) return new Response(original ?? file.body, { headers })
  const bounds = /^bytes=(\d*)-(\d*)$/.exec(range)
  const start = bounds?.[1] ? Number(bounds[1]) : Math.max(0, size - Number(bounds?.[2]))
  const end = bounds?.[1] && bounds[2] ? Math.min(Number(bounds[2]), size - 1) : size - 1
  if (!bounds || (!bounds[1] && !bounds[2]) || start >= size || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
  }
  headers.set('Content-Length', String(end + 1 - start))
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`)
  const blob = original ?? (await file.blob())
  return new Response(blob.slice(start, end + 1), { status: 206, headers })
}

// Only generated PDFs are served here. No chat navigation or API response is cached.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    !['GET', 'HEAD'].includes(event.request.method) ||
    url.origin !== self.location.origin ||
    !/^\/chat\/(?:local\/)?local-export\/[0-9a-f-]{36}\/(open|download)$/.test(url.pathname)
  )
    return
  event.respondWith(localPdf(event.request, url))
})
