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

// The Pages Worker authorizes every chat navigation and API request.
self.addEventListener('fetch', () => {})
