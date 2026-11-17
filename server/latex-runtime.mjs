import { latexRuntimeOrigin, latexRuntimeRoute } from '../src/services/latexRuntime.ts'

const asset =
  /^(?:wasm\/busytex\.wasm|bundles\/[\w-]+\.(?:json|data\.gz|raw)|api\/(?:texlive|ctan-pkg|fetch)\/[\w][\w.-]{0,100})$/

export async function readLatexRuntime(request, url, path) {
  if (request.method !== 'GET') return new Response(null, { status: 405 })
  const relative = path.slice(latexRuntimeRoute.length + 1)
  if (!asset.test(relative) || (url.search && !/^\?tlYear=\d{4}$/.test(url.search))) {
    return new Response(null, { status: 404 })
  }
  const range = request.headers.get('range')
  if (range && (!relative.endsWith('.raw') || !/^bytes=\d+-\d+$/.test(range))) {
    return new Response(null, { status: 416 })
  }
  try {
    const upstream = await fetch(`${latexRuntimeOrigin}/${relative}${url.search}`, {
      headers: { 'Accept-Encoding': 'identity', ...(range ? { Range: range } : {}) },
      redirect: 'manual',
      signal: AbortSignal.timeout(40000),
    })
    if (!upstream.ok) {
      return new Response(null, {
        status: upstream.status >= 300 && upstream.status < 400 ? 502 : upstream.status,
      })
    }
    const headers = new Headers({ 'Cache-Control': 'private, max-age=86400' })
    for (const name of [
      'content-type',
      'content-encoding',
      'content-range',
      'accept-ranges',
      'etag',
    ]) {
      const value = upstream.headers.get(name)
      if (value) headers.set(name, value)
    }
    return new Response(upstream.body, { status: upstream.status, headers, encodeBody: 'manual' })
  } catch {
    return new Response(null, { status: 502 })
  }
}
