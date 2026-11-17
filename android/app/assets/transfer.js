;(function receiveDownload(url, nonce) {
  if (location.origin !== 'https://sqrs.pages.dev') return false

  const timeout = setTimeout(() => window.removeEventListener('message', receive), 5000)
  window.addEventListener('message', receive)
  return true

  async function receive(event) {
    if (event.data !== nonce || event.ports.length !== 1) return

    clearTimeout(timeout)
    window.removeEventListener('message', receive)
    const port = event.ports[0]
    try {
      const response = await fetch(url, { credentials: 'same-origin', redirect: 'error' })
      if (!response.ok || !response.body) throw new Error('Download unavailable')
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break

        for (let offset = 0; offset < value.length; offset += 32768) {
          const part = value.subarray(offset, offset + 32768)
          const next = new Promise((resolve) => {
            port.onmessage = resolve
          })
          port.postMessage('data:' + btoa(String.fromCharCode(...part)))
          await next
        }
      }
      port.postMessage('done')
    } catch {
      port.postMessage('error')
    }
  }
})
