import { appUrl, isLocalChat } from '../../app/basePath.js'

const cacheName = isLocalChat ? 'sqrs-guest-pdf-v1' : 'sqrs-local-pdf-v1'
const maxAge = 24 * 60 * 60 * 1000

export async function keepPdfOnDevice(file: File) {
  if (!window.isSecureContext || !navigator.serviceWorker?.controller || !window.caches) {
    return null
  }
  const id = crypto.randomUUID()
  const root = new URL(appUrl(`local-export/${id}/`), location.href).href
  const cache = await caches.open(cacheName)
  const entries = await cache.keys()
  await Promise.all(
    entries.map(async (entry, index) => {
      const entryResponse = await cache.match(entry)
      if (
        index < entries.length - 11 ||
        Date.now() - Number(entryResponse?.headers.get('X-Local-Created')) > maxAge
      ) {
        await cache.delete(entry)
      }
    })
  )
  await cache.put(
    root + 'open',
    new Response(file, {
      headers: {
        'Content-Type': 'application/pdf',
        'X-Local-Created': String(Date.now()),
        'X-Local-Size': String(file.size),
        'X-Local-Filename': encodeURIComponent(file.name).replace(
          /[!'()*]/g,
          (char) => '%' + char.charCodeAt(0).toString(16)
        ),
      },
    })
  )
  const response = await fetch(root + 'open', {
    method: 'HEAD',
    signal: AbortSignal.timeout(2500),
  })
  if (!response.ok || response.headers.get('Content-Type') !== 'application/pdf') {
    return null
  }
  return { open: root + 'open', download: root + 'download' }
}
