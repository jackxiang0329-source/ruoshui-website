import { diagnoseDeviceFailure } from '../src/services/deviceDiagnostics.ts'
import { answerGuidance } from '../src/services/chat/answerGuidance.ts'
import { MAX_COUNT } from '../src/services/attachmentLimits.ts'
import {
  deviceEndpoint,
  deviceModelList,
  openCodeModelCatalog,
  readProbeMetadata,
  deviceApiPresets as devicePresets,
} from '../src/services/deviceApi.ts'
import { responseOutputText } from '../src/services/api/responsesRequest.ts'
import {
  addSearchContext,
  searchSourcesHeader,
  searchWeb,
  webSearchContext,
  WebSearchError,
} from './web-search.mjs'
import { addImageDescriptions, imageReaders, ImageAssistanceError } from './image-assistance.mjs'
import { fetchUpstream } from './upstream-fetch.mjs'
import {
  addCompatibleRoutes,
  compatibleConnections,
  publicConnections,
} from './compatible-models.mjs'
import {
  claudeTools,
  modelPresets,
  nativeRequest,
  providerFor,
  withKimiText,
} from './native-models.mjs'

const MAX_BODY = 12 * 1024 * 1024
const ROUTE_ID = /^[a-z0-9][a-z0-9_-]{0,47}$/
const RETRY_WITH_FALLBACK = new Set([429, 503])
const IMAGE = /^image\/(png|jpeg|gif|webp)$/
const REJECTED_IMAGE_STATUS = new Set([400, 415, 422])
const DEVICE_ROUTE = 'device-api'
function relayEndpoint(endpoint, allowed, site, path = 'chat/completions') {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return null
  try {
    const url = new URL(endpoint)
    const origins = (allowed || '').split(/[\s,]+/)
    return url.protocol === 'https:' &&
      url.origin !== site &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.pathname.endsWith('/' + path) &&
      origins.includes(url.origin)
      ? url.href
      : null
  } catch {
    return null
  }
}

const error = (status, message, code) =>
  Response.json(
    { error: { message, ...(code ? { code } : {}) } },
    { status, headers: { 'Cache-Control': 'no-store' } }
  )

async function deviceUpstreamError(response, catalog) {
  const reader = response.body?.getReader()
  const decoder = new TextDecoder()
  let hint = ''
  if (reader) {
    try {
      while (hint.length < 8192) {
        const chunk = await reader.read()
        if (chunk.done) break
        hint += decoder.decode(chunk.value.subarray(0, 8192), { stream: true })
      }
      hint += decoder.decode()
    } catch {
      // HTTP status is sufficient when the provider's error body is unreadable.
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
  let structured
  try {
    structured = JSON.parse(hint)?.error?.code
  } catch {
    // Some providers return a text error.
  }
  const code = diagnoseDeviceFailure(
    response.status,
    hint.slice(0, 8192),
    catalog,
    typeof structured === 'string' ? structured : undefined
  )
  return error(
    code === 'deviceBalance' ? 402 : response.status,
    catalog ? 'The provider did not return a model catalog' : 'API connection test failed',
    code
  )
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function loadRoutes(env) {
  const entries = JSON.parse(env.PROVIDERS_JSON || '[]')
  if (!Array.isArray(entries)) throw new Error('PROVIDERS_JSON must be an array')
  const routes = new Map()
  const custom = new Set(entries.map((entry) => entry?.id))
  const defaults = modelPresets
    .filter(({ id }) => !custom.has(id))
    .map((entry) => ({ ...entry, model: env[entry.modelEnv] || entry.model }))
  for (const entry of [...entries, ...defaults]) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !ROUTE_ID.test(entry.id) ||
      routes.has(entry.id) ||
      !['openai', 'anthropic', 'responses', 'gemini'].includes(entry.protocol) ||
      typeof entry.model !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/.test(entry.model) ||
      !/^UPSTREAM_[A-Z0-9_]+$/.test(entry.keyEnv)
    ) {
      throw new Error('Invalid model configuration')
    }
    const key = env[entry.keyEnv]
    if (typeof key !== 'string' || !key) continue
    const endpoint = new URL(entry.endpoint)
    const provider = providerFor(entry, endpoint)
    const endpointSuffix = {
      openai: '/chat/completions',
      anthropic: '/messages',
      responses: '/responses',
      gemini: '/models/',
    }[entry.protocol]
    if (
      endpoint.protocol !== 'https:' ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash ||
      !endpoint.pathname.endsWith(endpointSuffix) ||
      (['responses', 'gemini'].includes(entry.protocol) && !provider) ||
      (entry.protocol === 'gemini' && !/^[A-Za-z0-9._-]+$/.test(entry.model))
    ) {
      throw new Error('Each route requires its full HTTPS chat endpoint')
    }
    const thinking =
      entry.protocol === 'anthropic'
        ? ['adaptive', 'enabled'].includes(entry.thinking)
          ? entry.thinking
          : null
        : ['effort', 'deepseek', 'openrouter', 'qwen', 'gemini', 'doubao', 'kimi'].includes(
              entry.thinking
            )
          ? entry.thinking
          : null
    const search =
      entry.search === 'native' && ['gpt', 'claude', 'gemini', 'doubao', 'qwen'].includes(provider)
        ? provider
        : entry.protocol === 'openai' &&
            endpoint.origin === 'https://openrouter.ai' &&
            entry.search === 'openrouter'
          ? 'openrouter'
          : null
    const codeExecution =
      entry.codeExecution === true && ['gpt', 'claude', 'gemini'].includes(provider)
    const readLinks = entry.readLinks === true && ['claude', 'gemini'].includes(provider)
    routes.set(entry.id, {
      id: entry.id,
      label: typeof entry.label === 'string' && entry.label.trim() ? entry.label : entry.id,
      model: entry.model,
      endpoint:
        entry.protocol === 'gemini'
          ? `${endpoint.href}${entry.model}:streamGenerateContent?alt=sse`
          : endpoint.href,
      provider,
      key,
      protocol: entry.protocol,
      thinking,
      search,
      readLinks,
      codeExecution,
      video: entry.video === true && provider === 'gemini',
      images: entry.images === true,
      pdf:
        ['openai', 'anthropic', 'openrouter'].includes(entry.pdf) ||
        (entry.pdf && { gpt: 'responses', gemini: 'gemini', kimi: 'kimi' }[provider] === entry.pdf)
          ? entry.pdf
          : null,
      maxTokens:
        Number.isInteger(entry.maxTokens) && entry.maxTokens > 0
          ? Math.min(entry.maxTokens, 128000)
          : 8192,
      fallbackId: typeof entry.fallbackId === 'string' ? entry.fallbackId : null,
    })
  }
  return routes
}

export function publicRoutes(routes, sharedSearch, assistedImages = false) {
  return [...routes.values()].map(
    ({
      id,
      label,
      model,
      provider,
      thinking,
      search,
      images,
      pdf,
      video,
      readLinks,
      codeExecution,
      fallbackId,
    }) => ({
      id,
      label,
      model,
      thinking: Boolean(thinking),
      provider,
      search: Boolean(search || sharedSearch),
      searchMode: sharedSearch ? 'shared' : search ? 'native' : null,
      readLinks,
      codeExecution,
      video,
      images,
      assistedImages: !images && assistedImages,
      pdf: Boolean(pdf),
      fallback: !!fallbackId && fallbackId !== id && routes.has(fallbackId),
    })
  )
}

async function authorized(header, expected) {
  if (!expected || expected.length < 16 || !header?.startsWith('Bearer ')) return false
  const encoder = new TextEncoder()
  const [actual, reference] = await Promise.all(
    [header.slice(7), expected].map(
      async (token) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token)))
    )
  )
  let mismatch = 0
  for (let index = 0; index < reference.length; index++)
    mismatch |= actual[index] ^ reference[index]
  return mismatch === 0
}

export async function readJson(request) {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) {
    throw new RequestError(413, 'Request exceeds 12 MB')
  }
  const reader = request.body?.getReader()
  if (!reader) throw new RequestError(400, 'Request body is required')
  const decoder = new TextDecoder()
  let bytes = 0
  let json = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_BODY) {
        await reader.cancel()
        throw new RequestError(413, 'Request exceeds 12 MB')
      }
      json += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(json + decoder.decode())
  } catch {
    throw new RequestError(400, 'Malformed JSON')
  }
}

function checkBody(body) {
  if (
    !body ||
    typeof body.route !== 'string' ||
    (body.searchQuery !== undefined &&
      (typeof body.searchQuery !== 'string' || body.searchQuery.length > 760)) ||
    !Array.isArray(body.messages) ||
    !body.messages.length ||
    body.messages.length > 400 ||
    body.messages.at(-1)?.role !== 'user' ||
    body.messages.some(
      (item) =>
        !item ||
        !['user', 'assistant'].includes(item.role) ||
        typeof item.text !== 'string' ||
        (item.files !== undefined &&
          (!Array.isArray(item.files) ||
            item.role !== 'user' ||
            item.files.length > MAX_COUNT ||
            item.files.some(
              (file) =>
                !file ||
                typeof file.name !== 'string' ||
                typeof file.mime !== 'string' ||
                typeof file.data !== 'string' ||
                !file.data ||
                !/^[A-Za-z0-9+/]+={0,2}$/.test(file.data) ||
                (!IMAGE.test(file.mime) &&
                  file.mime !== 'application/pdf' &&
                  !/^video\/(mp4|webm)$/.test(file.mime))
            )))
    ) ||
    (!body.messages.at(-1).text.trim() && !body.messages.at(-1).files?.length)
  ) {
    throw new RequestError(400, 'Invalid conversation or attachment')
  }
  return body
}

const containsUrl = (text) => /https?:\/\/[^\s<>]+/i.test(text)

function supports(route, body, sharedSearch, assistedImages = false) {
  return (
    (!body.search || route.search || sharedSearch) &&
    (!body.readLinks || route.readLinks) &&
    (!body.codeExecution || route.codeExecution) &&
    body.messages.every(
      ({ files }) =>
        !files?.some(({ mime }) =>
          mime === 'application/pdf'
            ? !route.pdf
            : mime.startsWith('video/')
              ? !route.video
              : !route.images && !assistedImages
        )
    )
  )
}

function modelRequest(route, body) {
  const system = body.probe
    ? 'This is a connection test.'
    : [
        answerGuidance,
        'Discuss sensitive or controversial topics directly and neutrally when the user asks for analysis, education, or creative work.',
        ...(body.search
          ? [
              'When searching, prioritize official documentation, announcements and first-hand sources. Link to each source used and say when official sources do not verify a claim.',
            ]
          : []),
      ].join(' ')
  if (['responses', 'gemini'].includes(route.protocol)) return nativeRequest(route, body, system)
  const hasPdf = body.messages.some((item) =>
    item.files?.some(({ mime }) => mime === 'application/pdf')
  )
  if (route.protocol === 'anthropic') {
    const tools = route.provider === 'claude' ? claudeTools(body) : []
    return {
      ...(tools.length ? { tools } : {}),
      model: route.model,
      max_tokens: route.maxTokens,
      system,
      stream: true,
      messages: body.messages.map(({ role, text, files }) => ({
        role,
        content: files?.length
          ? [
              ...files.map(({ mime, data }) => ({
                type: mime === 'application/pdf' ? 'document' : 'image',
                source: { type: 'base64', media_type: mime, data },
              })),
              ...(text ? [{ type: 'text', text }] : []),
            ]
          : text,
      })),
      ...(body.thinking && route.thinking === 'adaptive' ? { thinking: { type: 'adaptive' } } : {}),
      ...(body.thinking && route.thinking === 'enabled' && route.maxTokens > 1024
        ? { thinking: { type: 'enabled', budget_tokens: Math.min(4096, route.maxTokens - 1) } }
        : {}),
    }
  }
  const messages = body.messages.map(({ role, text, files }) => ({
    role,
    content: files?.length
      ? [
          ...files.map(({ mime, name, data }) =>
            mime === 'application/pdf'
              ? { type: 'file', file: { filename: name, file_data: `data:${mime};base64,${data}` } }
              : mime.startsWith('video/')
                ? { type: 'video_url', video_url: { url: `data:${mime};base64,${data}` } }
                : { type: 'image_url', image_url: { url: `data:${mime};base64,${data}` } }
          ),
          ...(text ? [{ type: 'text', text }] : []),
        ]
      : text,
  }))
  const result = {
    model: route.model,
    stream: route.stream !== false,
    ...(body.probe
      ? { [route.provider === 'openai' ? 'max_completion_tokens' : 'max_tokens']: route.maxTokens }
      : {}),
    messages: [{ role: 'system', content: system }, ...messages],
  }
  if (route.thinking === 'effort' && body.thinking) result.reasoning_effort = route.effort ?? 'high'
  if (route.thinking === 'openrouter') result.reasoning = { enabled: body.thinking === true }
  if (route.thinking === 'qwen') result.enable_thinking = body.thinking === true
  if (route.thinking === 'deepseek')
    result.thinking = { type: body.thinking ? 'enabled' : 'disabled' }
  if (route.thinking === 'kimi') result.thinking = { type: body.thinking ? 'enabled' : 'disabled' }
  if (route.provider === 'qwen-ocr') {
    result.messages.shift()
  }
  if (body.search && route.search === 'qwen') {
    result.enable_search = true
    result.search_options = { enable_source: true }
  }
  const tools = []
  if (body.search && route.search === 'openrouter') tools.push({ type: 'openrouter:web_search' })
  if (body.fetchLinks) tools.push({ type: 'openrouter:web_fetch' })
  if (tools.length) result.tools = tools
  if (hasPdf && route.pdf === 'openrouter') result.plugins = [{ id: 'file-parser' }]
  return result
}

async function upstream(route, body, signal) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: route.stream === false ? 'application/json' : 'text/event-stream',
    ...(route.protocol === 'anthropic'
      ? { 'x-api-key': route.key, 'anthropic-version': '2023-06-01' }
      : route.protocol === 'gemini'
        ? { 'x-goog-api-key': route.key }
        : { Authorization: `Bearer ${route.key}` }),
  }
  if (route.pdf === 'kimi') {
    try {
      body = await withKimiText(route, body, signal)
    } catch (error) {
      return new Response(error.message, { status: 422 })
    }
  }
  try {
    return await fetchUpstream(route.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(modelRequest(route, body)),
      signal,
    })
  } catch {
    return error(502, 'The configured model endpoint could not be reached', 'deviceUnreachable')
  }
}

async function chatResponse(response, route, searchResults) {
  if (!response.ok) {
    if (
      route.pdf === 'kimi' &&
      response.status === 422 &&
      response.headers.get('content-type')?.startsWith('text/plain')
    )
      return error(422, await response.text())
    await response.body?.cancel()
    return error(response.status, `Model ${route.label} returned HTTP ${response.status}`)
  }
  const contentType = response.headers.get('Content-Type')
  if (route.stream !== undefined && contentType?.includes('application/json')) {
    const result = await response.json().catch(() => null)
    const choice = result?.choices?.[0]
    if (!choice?.message) return error(502, 'The model endpoint did not return a chat completion')
    const chunk = {
      choices: [{ delta: choice.message, finish_reason: choice.finish_reason }],
      usage: result.usage,
    }
    response = new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }
  if (route.protocol === 'responses' && contentType?.includes('application/json')) {
    const output = await response.json().catch(() => null)
    const text = responseOutputText(output)
    if (text === undefined) return error(502, 'The model endpoint did not return a response')
    const delta = { type: 'response.output_text.delta', delta: text }
    const complete = { type: 'response.completed', response: { usage: output.usage } }
    response = new Response(
      `data: ${JSON.stringify(delta)}\n\ndata: ${JSON.stringify(complete)}\n\n`,
      {
        headers: { 'Content-Type': 'text/event-stream' },
      }
    )
  }
  if (!response.body || !response.headers.get('Content-Type')?.includes('text/event-stream')) {
    await response.body?.cancel()
    return error(502, 'The model endpoint did not return an SSE stream')
  }
  return new Response(response.body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Chat-Protocol': route.protocol,
      'X-Chat-Model': encodeURIComponent(route.model),
      ...(searchResults ? { 'X-Chat-Search-Sources': searchSourcesHeader(searchResults) } : {}),
    },
  })
}

const hasImageAttachments = (body) =>
  body.messages.some(({ files }) => files?.some(({ mime }) => IMAGE.test(mime)))

async function readImagesForModel(body, target, routes, env, signal) {
  if (target.images || !hasImageAttachments(body)) {
    return body
  }
  addCompatibleRoutes(routes, await compatibleConnections(env))
  return addImageDescriptions(body, target, imageReaders(routes), signal)
}

async function answerWithAttachments(target, payload, routes, env, signal) {
  const prepared = await readImagesForModel(payload, target, routes, env, signal)
  const response = await upstream(target, prepared, signal)
  if (target.images && REJECTED_IMAGE_STATUS.has(response.status) && hasImageAttachments(payload)) {
    await response.body?.cancel().catch(() => {})
    const textOnly = await readImagesForModel(
      payload,
      { ...target, images: false },
      routes,
      env,
      signal
    )
    return upstream(target, textOnly, signal)
  }
  return response
}

async function listDeviceModels(request, env, deviceOnly) {
  if (request.method !== 'POST') return error(405, 'Method not allowed')
  const key = request.headers.get('X-SQRS-Device-Key')
  const { provider, endpoint } = (await readJson(request)) ?? {}
  if (!key || !/^[!-~]{1,512}$/.test(key)) return error(400, 'Invalid device API key')

  const preset =
    typeof provider === 'string' && Object.hasOwn(devicePresets, provider)
      ? devicePresets[provider]
      : null
  if (!preset && (provider !== 'custom' || deviceOnly))
    return error(403, '此入口无法通过站点读取该模型目录')

  const origin = new URL(request.url).origin
  const headers = { Accept: 'application/json' }
  let url
  if (preset?.protocol === 'gemini') {
    url = preset.endpoint.replace(/\/$/, '')
    headers['x-goog-api-key'] = key
  } else if (preset?.protocol === 'anthropic') {
    url = preset.endpoint.replace(/\/messages$/, '/models')
    headers['x-api-key'] = key
    headers['anthropic-version'] = '2023-06-01'
  } else {
    url = preset
      ? deviceEndpoint(preset.endpoint, 'models', origin)
      : relayEndpoint(endpoint, env.DEVICE_API_ALLOWED_ORIGINS, origin, 'models')
    headers.Authorization = `Bearer ${key}`
  }
  if (!url) return error(403, '此中转域名尚未加入站点转发白名单', 'deviceRelayDenied')
  let upstream
  try {
    upstream = await fetchUpstream(url, { method: 'GET', headers, signal: request.signal })
  } catch {
    return error(502, 'The model catalog endpoint could not be reached', 'deviceUnreachable')
  }
  if (!upstream.ok) return deviceUpstreamError(upstream, true)
  const models = deviceModelList(
    await readJson(upstream),
    preset?.protocol === 'gemini',
    url === openCodeModelCatalog &&
      (!preset && typeof endpoint === 'string' && endpoint.endsWith('/responses')
        ? 'responses'
        : 'openai')
  )
  return Response.json({ data: models }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function handleApi(
  request,
  env,
  basePath = '/',
  { sessionAuthorized = false, deviceOnly = false } = {}
) {
  const path = new URL(request.url).pathname.slice(basePath.length - 1)
  if (
    deviceOnly &&
    (!['/api/chat', '/api/device-models'].includes(path) || request.method !== 'POST')
  )
    return error(403, 'This service requires private chat login')
  if (path === '/api/health' && request.method === 'GET') {
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (
    ![
      '/api/catalog',
      '/api/chat',
      '/api/web-search',
      '/api/attachment-images',
      '/api/device-models',
    ].includes(path)
  )
    return error(404, 'Unknown API route')
  if (!sessionAuthorized && !deviceOnly) {
    if (!env.APP_ACCESS_TOKEN || env.APP_ACCESS_TOKEN.length < 16) {
      return error(503, 'Add APP_ACCESS_TOKEN to Cloudflare Variables and Secrets')
    }
    if (!(await authorized(request.headers.get('Authorization'), env.APP_ACCESS_TOKEN))) {
      return error(401, 'The app access token is invalid')
    }
  }
  try {
    if (path === '/api/device-models') {
      if (!sessionAuthorized && !deviceOnly) return error(403, 'Private chat login is required')
      return await listDeviceModels(request, env, deviceOnly)
    }
    const sharedSearch =
      !deviceOnly &&
      (sessionAuthorized || env.SEARCH_ALLOW_TAVILY_FALLBACK === 'true' || !!env.SEARCH_SEARXNG_URL)
    if (path === '/api/web-search') {
      if (!sessionAuthorized) return error(403, 'Private chat login is required')
      if (request.method !== 'POST') return error(405, 'Method not allowed')
      const { query } = (await readJson(request)) ?? {}
      if (typeof query !== 'string' || !query.trim() || query.length > 760)
        return error(400, '请输入要联网检索的文字，最多 760 字。')
      const sources = await searchWeb(env, query, request.signal)
      return Response.json(
        { context: webSearchContext(sources) },
        {
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Chat-Search-Sources': searchSourcesHeader(sources),
          },
        }
      )
    }
    const routes = deviceOnly ? new Map() : loadRoutes(env)
    if (path === '/api/attachment-images') {
      if (!sessionAuthorized) return error(403, 'Private chat login is required')
      if (request.method !== 'POST') return error(405, 'Method not allowed')
      const { batches } = (await readJson(request)) ?? {}
      if (
        !Array.isArray(batches) ||
        !batches.length ||
        batches.length > MAX_COUNT ||
        batches.some(
          (files) =>
            !Array.isArray(files) ||
            !files.length ||
            files.length > MAX_COUNT ||
            files.some(
              (file) =>
                !file ||
                typeof file.name !== 'string' ||
                typeof file.mime !== 'string' ||
                !IMAGE.test(file.mime)
            )
        ) ||
        batches.reduce((count, files) => count + files.length, 0) > MAX_COUNT
      ) {
        return error(400, 'Invalid image attachments')
      }
      const body = checkBody({
        route: 'attachment-images',
        messages: batches.map((files) => ({ role: 'user', text: '', files })),
      })
      const recognized = await readImagesForModel(
        body,
        { images: false },
        routes,
        env,
        request.signal
      )
      return Response.json(
        { descriptions: recognized.messages.map(({ text }) => text.trim()) },
        { headers: { 'Cache-Control': 'private, no-store' } }
      )
    }
    if (path === '/api/catalog' && request.method === 'GET') {
      const refresh = new URL(request.url).searchParams.get('refresh') === '1'
      const connections = await compatibleConnections(env, { refresh })
      addCompatibleRoutes(routes, connections)
      return Response.json(
        {
          routes: publicRoutes(routes, sharedSearch, imageReaders(routes).length > 0),
          sharedSearch: sharedSearch,
          services: publicConnections(connections),
          presets: modelPresets.map(({ id, label, keyEnv, modelEnv, model }) => ({
            id,
            label,
            keyEnv,
            modelEnv,
            model,
            ready: routes.has(id),
          })),
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }
    if (path !== '/api/chat' || request.method !== 'POST') return error(405, 'Method not allowed')
    const body = checkBody(await readJson(request))
    if (deviceOnly && body.route !== DEVICE_ROUTE) return error(403, '请先配置自己的 API 密钥')
    if (body.probe && ((!sessionAuthorized && !deviceOnly) || body.route !== DEVICE_ROUTE)) {
      return error(400, 'Invalid connection test')
    }
    const prompt = body.searchQuery ?? body.messages.at(-1).text.split('\n\n[File: ', 1)[0]
    if (body.route === DEVICE_ROUTE && (sessionAuthorized || deviceOnly)) {
      const key = request.headers.get('X-SQRS-Device-Key')
      const { provider, model, images, endpoint, mode } = body.device ?? {}
      const custom = provider === 'custom'
      if (deviceOnly && custom) return error(403, '本地模式的自定义 API 须由浏览器直连')
      const preset =
        typeof provider === 'string' && Object.hasOwn(devicePresets, provider)
          ? devicePresets[provider]
          : null
      if (
        (!custom && !preset) ||
        (custom && mode !== undefined && !['openai', 'responses'].includes(mode)) ||
        typeof model !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/.test(model) ||
        (provider === 'gemini' && !/^[A-Za-z0-9._-]+$/.test(model)) ||
        !key ||
        !/^[!-~]{1,512}$/.test(key)
      ) {
        return error(400, 'Invalid device API configuration')
      }
      const protocol = preset?.protocol ?? mode ?? 'openai'
      const url = custom
        ? relayEndpoint(
            endpoint,
            env.DEVICE_API_ALLOWED_ORIGINS,
            new URL(request.url).origin,
            protocol === 'responses' ? 'responses' : 'chat/completions'
          )
        : preset.endpoint
      if (!url) {
        return error(
          403,
          '此中转域名尚未加入站点转发白名单，可使用浏览器直连。',
          'deviceRelayDenied'
        )
      }
      const device = {
        id: DEVICE_ROUTE,
        label: model,
        model,
        key,
        protocol,
        endpoint: protocol === 'gemini' ? `${url}${model}:streamGenerateContent?alt=sse` : url,
        provider: provider === 'doubao' || provider === 'openai' ? provider : null,
        maxTokens: body.probe ? 64 : 8192,
        images: images === true && provider !== 'deepseek',
        pdf: null,
        video: false,
        thinking: provider === 'deepseek' ? 'deepseek' : null,
        search: null,
        readLinks: false,
        codeExecution: false,
        fallbackId: null,
        stream: protocol === 'openai' ? true : undefined,
      }
      if (body.probe === true) {
        const test = {
          ...device,
          stream:
            device.protocol === 'openai' || (custom && protocol === 'responses')
              ? false
              : device.stream,
        }
        const response = await upstream(
          test,
          {
            messages: [{ role: 'user', text: 'Reply OK.' }],
            probe: true,
          },
          request.signal
        )
        if (!response.ok) return deviceUpstreamError(response, false)
        let metadata = {}
        const jsonResponse = response.headers.get('Content-Type')?.includes('application/json')
        if (test.protocol === 'openai' || (test.protocol === 'responses' && jsonResponse)) {
          const result = await response.json().catch(() => null)
          const valid =
            test.protocol === 'openai'
              ? result?.choices?.[0]?.message
              : responseOutputText(result) !== undefined
          if (!valid) return error(502, 'Invalid model response', 'deviceInvalidReply')
          metadata = readProbeMetadata(result)
        } else {
          const valid = response.headers.get('Content-Type')?.includes('text/event-stream')
          await response.body?.cancel()
          if (!valid) return error(502, 'Invalid model response', 'deviceInvalidReply')
        }
        return Response.json(
          { ok: true, ...metadata },
          { headers: { 'Cache-Control': 'no-store' } }
        )
      }
      if (!supports(device, body, sharedSearch, !deviceOnly)) {
        return error(422, 'The device model does not support the requested tools or attachments')
      }
      if (deviceOnly) return chatResponse(await upstream(device, body, request.signal), device)
      const sources = body.search ? await searchWeb(env, prompt, request.signal) : undefined
      const payload = sources ? addSearchContext(body, sources) : body
      return await chatResponse(
        await answerWithAttachments(device, payload, routes, env, request.signal),
        device,
        sources
      )
    }
    if (!routes.has(body.route)) {
      addCompatibleRoutes(routes, await compatibleConnections(env, { routeId: body.route }))
    }
    let route = routes.get(body.route)
    if (!route) return error(404, 'The selected model is not configured')
    if (!supports(route, body, sharedSearch, true)) {
      if (body.search && !route.search && !sharedSearch) {
        return error(503, '这个入口未启用通用联网搜索。')
      }
      return error(422, 'This model does not support the requested tools or attachments')
    }
    let searchResults
    const send = async (target) => {
      let payload = { ...body, fetchLinks: target.search === 'openrouter' && containsUrl(prompt) }
      if (body.search && sharedSearch) {
        searchResults ??= await searchWeb(env, prompt, request.signal)
        payload = addSearchContext(payload, searchResults)
      }
      return answerWithAttachments(target, payload, routes, env, request.signal)
    }
    let response = await send(route)
    const fallback = routes.get(route.fallbackId)
    if (
      body.fallback === true &&
      RETRY_WITH_FALLBACK.has(response.status) &&
      fallback &&
      fallback.id !== route.id &&
      supports(fallback, body, sharedSearch, true)
    ) {
      await response.body?.cancel()
      route = fallback
      response = await send(route)
    }
    return await chatResponse(response, route, searchResults)
  } catch (cause) {
    if (
      cause instanceof RequestError ||
      cause instanceof WebSearchError ||
      cause instanceof ImageAssistanceError
    ) {
      return error(cause.status, cause.message)
    }
    return error(500, 'Check the server-side model configuration')
  }
}
