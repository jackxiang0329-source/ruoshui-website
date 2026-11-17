import { fetchUpstream } from './upstream-fetch.mjs'
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/
const CHAT_SUFFIX = '/chat/completions'
const CACHE_TIME = 120_000
const ERROR_CACHE_TIME = 15_000

const services = [
  {
    id: 'amd-lab',
    label: 'AMD Token Lab',
    keyEnv: 'UPSTREAM_AMD_TOKEN_LAB',
    base: 'https://api.tokenlab.amd.com/v1',
    amd: true,
  },
  {
    id: 'amd-cn',
    label: 'AMD Token Factory',
    keyEnv: 'UPSTREAM_AMD_TOKEN_FACTORY',
    base: 'https://developer.amd.com.cn/radeon/api/v1',
    amd: true,
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    keyEnv: 'UPSTREAM_NVIDIA',
    base: 'https://integrate.api.nvidia.com/v1',
  },
  { id: 'relay', label: 'OpenAI 兼容中转站', keyEnv: 'UPSTREAM_RELAY' },
]

const amdTypes = {
  'mineru2.5-pro': 'ocr',
  omnivoice: 'speech',
  clef: 'decision',
  d3: 'decision',
  'd3-flash': 'decision',
}
const amdMaxEffort = new Map([
  ['deepseek-v4-flash', 'max'],
  ['deepseek-v4-flash-vision-exp', 'max'],
  ['deepseek-v4.1-flash', 'max'],
  ['qwen3.8-27b', 'xhigh'],
  ['glm-5.3-flash', 'high'],
])
const nvidiaKinds = new Map([
  ['nvidia/llama-3.1-nemoguard-8b-topic-control', 'moderation'],
  ['nvidia/llama-3.1-nemotron-safety-guard-8b-v3', 'moderation'],
  ['nvidia/nemotron-3.5-content-safety', 'moderation'],
  ['nvidia/nvclip', 'embedding'],
])
// Entries still advertised by the trial catalog whose hosted function returned 404.
const nvidiaInactive = new Set([
  'bigcode/starcoder2-15b',
  'google/gemma-3-4b-it',
  'google/gemma-3-12b-it',
  'nvidia/cosmos-reason2-8b',
  'nvidia/embed-qa-4',
  'nvidia/llama-3.2-nemoretriever-1b-vlm-embed-v1',
  'nvidia/llama-3.2-nv-embedqa-1b-v1',
  'nvidia/nemotron-3.5-content-safety',
  'nvidia/nv-embedqa-mistral-7b-v2',
  'nvidia/nvclip',
  'snowflake/arctic-embed-l',
])
const nvidiaVision = new Set([
  'google/gemma-3-4b-it',
  'google/gemma-3-12b-it',
  'google/gemma-4-31b-it',
  'meta/muse-glimmer-30b',
  'mistralai/mistral-large-4-1t-a52b',
  'nvidia/cosmos-reason2-8b',
  'nvidia/ising-calibration-1.5-31b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'nvidia/nemotron-3.5-content-safety',
  'nvidia/nemotron-3.5-embed-1b',
  'nvidia/nemotron-3.5-embed-8b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'stepfun-ai/step-5-preview',
  'z-ai/glm-5.3-flash',
])
const cache = new Map()

export function relayBaseUrl(value) {
  const url = new URL(value.trim())
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('RELAY_BASE_URL must be an HTTPS URL without credentials, query or fragment')
  }
  const path = url.pathname.replace(/\/+$/, '')
  return url.origin + (path.endsWith(CHAT_SUFFIX) ? path.slice(0, -CHAT_SUFFIX.length) : path)
}

function serviceConfig(service, env) {
  const key = env[service.keyEnv]?.trim()
  const rawBase = service.base || env.RELAY_BASE_URL?.trim()
  if (!key || !rawBase) return { state: 'unconfigured' }
  try {
    const base = relayBaseUrl(rawBase)
    const manual = service.id === 'relay' ? (env.RELAY_MODEL_IDS ?? '').trim() : ''
    const ids = manual
      ? [
          ...new Set(
            manual
              .split(/[\n,]+/)
              .map((id) => id.trim())
              .filter(Boolean)
          ),
        ]
      : []
    if (manual && (!ids.length || ids.some((id) => !MODEL_ID.test(id)))) {
      return { state: 'invalid' }
    }
    return { state: 'configured', key, base, ids }
  } catch {
    return { state: 'invalid' }
  }
}

async function stableRouteId(serviceId, model) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(model))
  const hash = [...new Uint8Array(bytes, 0, 12)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  return `${serviceId}-${hash}`
}

function modelKind(service, model) {
  const amdKind =
    service.amd && Object.hasOwn(amdTypes, model.id.toLowerCase())
      ? amdTypes[model.id.toLowerCase()]
      : null
  if (amdKind) return amdKind
  const outputs = model.architecture?.output_modalities
  if (service.id === 'nvidia') {
    if (nvidiaInactive.has(model.id) || model.id === 'nvidia/ai-synthetic-video-detector') {
      return 'other'
    }
    const kind = nvidiaKinds.get(model.id)
    if (kind) return kind
    if (
      /(?:^|[^a-z])embed(?:ding|qa)?(?:$|[^a-z])/i.test(model.id) ||
      (Array.isArray(outputs) && outputs.includes('embedding'))
    ) {
      return 'embedding'
    }
  }
  return !Array.isArray(outputs) || outputs.length === 0 || outputs.includes('text')
    ? 'chat'
    : 'other'
}

async function discover(service, config) {
  const { key, base, ids } = config
  try {
    let entries
    if (ids.length) {
      entries = ids.map((id) => ({ id }))
    } else {
      const res = await fetchUpstream(`${base}/models`, {
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(service.id === 'relay' ? 8_000 : 25_000),
      })
      if (!res.ok) {
        await res.body?.cancel().catch(() => {})
        return {
          state: 'unavailable',
          status: res.status,
          models: [],
        }
      }
      entries = (await res.json())?.data
    }
    if (!Array.isArray(entries)) return { state: 'unavailable', models: [] }

    const unique = new Map()
    for (const entry of entries) {
      if (typeof entry?.id !== 'string' || !MODEL_ID.test(entry.id)) continue
      // Token Factory's free flag means zero points, within its complimentary daily quota.
      if (['amd-lab', 'nvidia'].includes(service.id) && entry.free === false) continue
      unique.set(entry.id, entry)
    }
    const models = await Promise.all(
      [...unique.values()].map(async (entry) => {
        const kind = modelKind(service, entry)
        const inputs = entry.architecture?.input_modalities
        const providers = Array.isArray(entry.providers) ? entry.providers : []
        const options = Array.isArray(entry.supported_parameters) ? entry.supported_parameters : []
        const effort = service.amd
          ? (amdMaxEffort.get(entry.id.toLowerCase()) ??
            (options.includes('reasoning_effort') ? 'high' : null))
          : options.includes('reasoning_effort')
            ? 'high'
            : null
        return {
          id: await stableRouteId(service.id, entry.id),
          model: entry.id,
          kind,
          images:
            (Array.isArray(inputs) && inputs.includes('image')) ||
            providers.some((provider) => provider?.vision === true) ||
            (service.id === 'nvidia' && nvidiaVision.has(entry.id)),
          video: service.id === 'nvidia' && entry.id === 'google/gemma-4-31b-it',
          thinking: effort ? 'effort' : null,
          effort,
          stream: !providers.length || providers.some((provider) => provider?.streaming !== false),
        }
      })
    )
    return { state: 'ready', models }
  } catch (error) {
    return {
      state: 'unavailable',
      status: error?.name === 'TimeoutError' ? 504 : 502,
      models: [],
    }
  }
}

async function connection(service, env, refresh) {
  const config = serviceConfig(service, env)
  if (config.state !== 'configured') {
    cache.delete(service.id)
    return { ...service, ...config, models: [] }
  }
  const prior = cache.get(service.id)
  const manual = config.ids.join(',')
  if (
    !prior ||
    prior.key !== config.key ||
    prior.base !== config.base ||
    prior.manual !== manual ||
    prior.expires <= Date.now() ||
    (refresh && prior.expires !== Infinity)
  ) {
    const current = { key: config.key, base: config.base, manual, expires: Infinity }
    current.result = discover(service, config).then((result) => {
      current.expires = Date.now() + (result.state === 'ready' ? CACHE_TIME : ERROR_CACHE_TIME)
      return result
    })
    cache.set(service.id, current)
  }
  const { result } = cache.get(service.id)
  return { ...service, base: config.base, key: config.key, ...(await result) }
}

export async function compatibleConnections(env, { routeId, refresh = false } = {}) {
  const selected = routeId ? services.filter(({ id }) => routeId.startsWith(`${id}-`)) : services
  return Promise.all(selected.map((service) => connection(service, env, refresh)))
}

export function addCompatibleRoutes(routes, connections) {
  for (const service of connections) {
    for (const { id, model, kind, thinking, effort, images, video, stream } of service.models) {
      if (kind !== 'chat' || routes.has(id)) continue
      routes.set(id, {
        id,
        model,
        label: `${service.label} · ${model}`,
        protocol: 'openai',
        endpoint: `${service.base}${CHAT_SUFFIX}`,
        key: service.key,
        provider: service.id,
        thinking,
        effort,
        search: null,
        readLinks: false,
        codeExecution: false,
        video,
        images,
        pdf: null,
        stream,
      })
    }
  }
}

export const publicConnections = (connections) =>
  connections.map(({ id, label, keyEnv, state, status, models }) => ({
    id,
    label,
    keyEnv,
    state,
    status,
    models: models.map(({ id, model, kind, images }) => ({ id, model, kind, images })),
  }))
