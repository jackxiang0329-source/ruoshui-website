import presets from './deviceApiPresets.json' with { type: 'json' }

export const deviceApiPresets = presets
export type DeviceProvider = keyof typeof presets | 'custom'
export const officialDeviceProviders = [
  'openai',
  'claude',
  'gemini',
  'xai',
  'mistral',
  'cohere',
  'qwen',
  'doubao',
  'kimi',
  'zhipu',
  'minimax',
  'hunyuan',
  'baidu',
  'stepfun',
  'mimo',
  'spark',
  'openai-responses',
] as const satisfies readonly DeviceProvider[]

export const relayDeviceProviders = [
  'openrouter',
  'siliconflow',
  'opencode-console',
  'nvidia',
  'groq',
  'together',
  'fireworks',
  'deepinfra',
  'huggingface',
  'vercel-ai-gateway',
] as const satisfies readonly DeviceProvider[]

export type DeviceMode = 'openai' | 'responses'
export type DeviceConnection = {
  provider: DeviceProvider
  key: string
  endpoint?: string
  viaSite?: boolean
  mode?: DeviceMode
}
export type DeviceApi = DeviceConnection & {
  id: string
  label: string
  model: string
  images: boolean
  lastProbe?: DeviceProbe
}
export type DeviceModel = { id: string; label: string }

export type DeviceProbe = { model?: string; inputTokens?: number; outputTokens?: number }

export const isRelayProvider = (provider: DeviceProvider) =>
  provider === 'custom' || relayDeviceProviders.some((id) => id === provider)

/** Only accept model identifiers and token counters from upstream metadata. */
export function readProbeMetadata(value: unknown, suppliedByGateway = false): DeviceProbe {
  if (!value || typeof value !== 'object') {
    return {}
  }
  const result = value as {
    model?: unknown
    usage?: unknown
    inputTokens?: unknown
    outputTokens?: unknown
  }
  const usage = result.usage as Record<string, unknown> | null | undefined
  const count = (value: unknown) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
  return {
    model:
      typeof result.model === 'string' &&
      /^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,189}$/.test(result.model)
        ? result.model
        : undefined,
    inputTokens: count(
      suppliedByGateway ? result.inputTokens : (usage?.input_tokens ?? usage?.prompt_tokens)
    ),
    outputTokens: count(
      suppliedByGateway ? result.outputTokens : (usage?.output_tokens ?? usage?.completion_tokens)
    ),
  }
}

export const deviceRoutePrefix = 'device-api-'
export const openCodeModelCatalog = 'https://opencode.ai/inference/v1/models'
export const deviceModelPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/

export function deviceEndpoint(
  value: string,
  path: 'chat/completions' | 'responses' | 'models',
  siteOrigin = typeof location === 'undefined' ? '' : location.origin
) {
  try {
    const url = new URL(value.trim())
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.hash ||
      url.origin === siteOrigin
    ) {
      return undefined
    }
    const base = url.pathname
      .replace(/\/+$/, '')
      .replace(/\/(chat\/completions|responses|models)$/, '')
    url.pathname =
      path === 'models' && url.origin === 'https://opencode.ai' && base === '/inference/openai/v1'
        ? new URL(openCodeModelCatalog).pathname
        : `${base}/${path}`
    return url.href
  } catch {
    return undefined
  }
}

export function compatibleEndpoint(value: string, mode: DeviceMode = 'openai') {
  return deviceEndpoint(value, mode === 'responses' ? 'responses' : 'chat/completions')
}

export function deviceModelList(
  payload: unknown,
  gemini = false,
  openCodeMode: DeviceMode | false = false
): DeviceModel[] {
  if (typeof payload !== 'object' || !payload) {
    return []
  }
  const catalog = payload as { data?: unknown; models?: unknown; default_model?: unknown }
  const entries = gemini ? catalog.models : (catalog.data ?? catalog.models)
  if (!Array.isArray(entries)) {
    return []
  }
  const models = new Map<string, DeviceModel>()
  for (const entry of entries) {
    const id =
      gemini && typeof entry?.name === 'string' ? entry.name.replace(/^models\//, '') : entry?.id
    if (
      typeof id !== 'string' ||
      !deviceModelPattern.test(id) ||
      models.has(id) ||
      (openCodeMode &&
        (id.endsWith('-free') ||
          (entry.cost?.text?.input?.price === 0 && entry.cost?.text?.output?.price === 0) ||
          (entry.api &&
            !Object.hasOwn(
              entry.api,
              openCodeMode === 'responses' ? 'responses' : 'chat-completions'
            )))) ||
      /(?:^|[/:_.-])(?:embeddings?|rerank(?:er)?|moderation|whisper|tts|transcribe|realtime|diffusion|dall-e|gpt-image)(?:$|[/:_.-])/i.test(
        id
      ) ||
      (gemini &&
        !(
          Array.isArray(entry.supportedGenerationMethods) &&
          entry.supportedGenerationMethods.includes('generateContent')
        ))
    ) {
      continue
    }
    const name = entry.display_name ?? entry.displayName ?? entry.label ?? entry.name
    models.set(id, {
      id,
      label: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : id,
    })
    if (models.size >= 500) {
      break
    }
  }
  const preferred =
    typeof catalog.default_model === 'string' ? models.get(catalog.default_model) : undefined
  if (preferred) {
    models.delete(preferred.id)
  }
  return preferred ? [preferred, ...models.values()] : [...models.values()]
}
