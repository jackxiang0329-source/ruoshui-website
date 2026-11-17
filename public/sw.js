/* Cache only the app shell and compiled assets inside this app's scope. */
const ROOT = new URL(self.registration.scope).pathname
const CACHE = 'ruoshui-chat-shell:' + ROOT + ':v2'
const asset = (path) => ROOT + path

async function cacheShell(cache, response) {
  const html = await response.clone().text()
  const bundles = [...html.matchAll(/(?:src|href)=["']\.?\/?(static\/[^"']+\.(?:css|js))["']/g)]
    .map((match) => asset(match[1]))
  await cache.addAll([...new Set(bundles)])
  await cache.put(ROOT, response)
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const response = await fetch(ROOT, { cache: 'reload' })
    if (!response.ok) throw new Error('Could not cache app shell')
    await cache.addAll(['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'].map(asset))
    await cacheShell(cache, response)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('ruoshui-chat-shell:' + ROOT + ':') && key !== CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && url.pathname === ROOT) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      try {
        const response = await fetch(request, { cache: 'no-cache' })
        if (response.ok) await cacheShell(cache, response.clone()).catch(() => {})
        return response
      } catch {
        return (await cache.match(ROOT)) ?? Response.error()
      }
    })())
    return
  }
  if (url.pathname.startsWith(asset('static/'))) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const cached = await cache.match(request)
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone())
      return response
    })())
  }
})
