export async function fetchUpstream(url, options) {
  const response = await fetch(url, { ...options, redirect: 'manual' })
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => {})
    throw new Error('The upstream endpoint redirected the request')
  }
  return response
}
