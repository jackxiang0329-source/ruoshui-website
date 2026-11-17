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

// Only generated PDFs are served here. No chat navigation or API response is cached.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !/^\/chat\/local-export\/[0-9a-f-]{36}\/(open|download)$/.test(url.pathname)
  )
    return
  event.respondWith(
    (async () => {
      const mode = url.pathname.split('/').at(-1)
      url.pathname = url.pathname.replace(/\/(open|download)$/, '/open')
      url.search = ''
      const cache = await caches.open('sqrs-local-pdf-v1')
      const file = await cache.match(url.href)
      if (!file || Date.now() - Number(file.headers.get('X-Local-Created')) > 86400000) {
        return new Response('PDF is no longer available on this device', { status: 404 })
      }
      return new Response(file.body, {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Disposition':
            (mode === 'download' ? 'attachment' : 'inline') +
            '; filename="document.pdf"; filename*=UTF-8\'\'' +
            (file.headers.get('X-Local-Filename') ?? 'document.pdf'),
        },
      })
    })()
  )
})
