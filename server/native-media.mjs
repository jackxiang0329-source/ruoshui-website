import { fetchUpstream } from './upstream-fetch.mjs'
const imageServices = {
  gpt: { label: 'GPT Image', keyEnv: 'UPSTREAM_OPENAI', modelEnv: 'MODEL_IMAGE_GPT' },
  gemini: {
    label: 'Gemini · Nano Banana',
    keyEnv: 'UPSTREAM_GEMINI',
    modelEnv: 'MODEL_IMAGE_GEMINI',
  },
  doubao: { label: '豆包 · Seedream', keyEnv: 'UPSTREAM_DOUBAO', modelEnv: 'MODEL_IMAGE_DOUBAO' },
}
const validModel = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

export function imageProviders(env) {
  return [
    ...(env.CHAT_AI ? [{ id: 'flux', label: 'Cloudflare · FLUX' }] : []),
    ...Object.entries(imageServices)
      .filter(([, service]) => env[service.keyEnv] && validModel.test(env[service.modelEnv] ?? ''))
      .map(([id, { label }]) => ({ id, label })),
  ]
}

export async function providerImage(env, provider, prompt, signal) {
  const service = imageServices[provider]
  const key = env[service.keyEnv]
  const model = env[service.modelEnv]
  const gemini = provider === 'gemini'
  const endpoint = gemini
    ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
    : provider === 'doubao'
      ? 'https://ark.cn-beijing.volces.com/api/v3/images/generations'
      : 'https://api.openai.com/v1/images/generations'
  const body = gemini
    ? {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'] },
      }
    : provider === 'doubao'
      ? { model, prompt, size: '2048x2048', response_format: 'b64_json', watermark: true }
      : { model, prompt, size: '1024x1024', n: 1, output_format: 'png' }
  const response = await fetchUpstream(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(gemini ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` }),
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} from the configured image provider`)
  const result = await response.json()
  if (gemini)
    return result.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .find((part) => !part.thought && part.inlineData?.data)?.inlineData.data
  return result.data?.[0]?.b64_json
}

const seedanceEndpoint = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks'
const taskId = /^cgt-[a-z\d-]{3,96}$/i
const videoStatuses = ['queued', 'running', 'succeeded', 'failed', 'expired', 'cancelled']

export function videoEnabled(env) {
  return Boolean(env.UPSTREAM_DOUBAO && validModel.test(env.MODEL_VIDEO_DOUBAO ?? ''))
}

export async function seedanceTask(env, { prompt, id }, signal) {
  if (id && !taskId.test(id)) return null
  const response = await fetchUpstream(id ? `${seedanceEndpoint}/${id}` : seedanceEndpoint, {
    method: id ? 'GET' : 'POST',
    signal,
    headers: { Authorization: `Bearer ${env.UPSTREAM_DOUBAO}`, 'Content-Type': 'application/json' },
    ...(id
      ? {}
      : {
          body: JSON.stringify({
            model: env.MODEL_VIDEO_DOUBAO,
            content: [{ type: 'text', text: prompt }],
          }),
        }),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} from Seedance`)
  const result = await response.json()
  if (typeof result.id !== 'string' || !taskId.test(result.id))
    throw new Error('Invalid Seedance task id')
  if (!id) return { id: result.id, status: 'queued' }
  if (!videoStatuses.includes(result.status)) throw new Error('Invalid Seedance task status')
  const preview = result.status === 'succeeded' && result.content?.video_url
  return {
    id: result.id,
    status: result.status,
    ...(typeof preview === 'string' && /^https:\/\//i.test(preview) ? { url: preview } : {}),
  }
}
