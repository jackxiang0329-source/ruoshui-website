import { compatibleConnections } from './compatible-models.mjs'
import { readJson } from './gateway.mjs'
import { fetchUpstream } from './upstream-fetch.mjs'

const TOPIC_MODEL = 'nvidia/llama-3.1-nemoguard-8b-topic-control'
const MAX_IMAGE_URI = 274_000
const IMAGE_URI = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const problem = (message, status) => json({ error: { message } }, status)

function toolRequest(model, body) {
  const input = typeof body.input === 'string' ? body.input.trim() : ''
  const image = typeof body.image === 'string' ? body.image : ''
  if (input.length > 8_000 || (!input && !image)) return null
  if (image && (!model.images || image.length > MAX_IMAGE_URI || !IMAGE_URI.test(image))) {
    return null
  }
  if (model.kind === 'embedding') {
    const item = image && input ? `${input}<img src="${image}" />` : image || input
    return {
      path: '/embeddings',
      data: {
        model: model.model,
        input: [item],
        encoding_format: 'float',
        ...(model.model === 'nvidia/nvclip'
          ? {}
          : { input_type: image || body.inputType === 'passage' ? 'passage' : 'query' }),
      },
    }
  }
  if (model.kind !== 'moderation') return null
  const system = typeof body.policy === 'string' ? body.policy.trim() : ''
  if (model.model === TOPIC_MODEL && (!system || system.length > 2_000)) return null
  const user = image
    ? [
        ...(input ? [{ type: 'text', text: input }] : []),
        { type: 'image_url', image_url: { url: image } },
      ]
    : input
  return {
    path: '/chat/completions',
    data: {
      model: model.model,
      stream: false,
      max_tokens: 192,
      messages: [
        ...(model.model === TOPIC_MODEL ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: user },
      ],
    },
  }
}

export async function runNvidiaTool(request, env) {
  if (request.method !== 'POST') return problem('Method not allowed', 405)
  let body
  try {
    body = await readJson(request)
  } catch (error) {
    return problem(error.message, error.status ?? 400)
  }
  if (typeof body?.route !== 'string' || !/^nvidia-[0-9a-f]{24}$/.test(body.route)) {
    return problem('请选择已接入的 NVIDIA 工具模型。', 400)
  }
  const [service] = await compatibleConnections(env, { routeId: body.route })
  const model = service.models.find(({ id }) => id === body.route)
  if (!model) return problem('当前 NVIDIA 目录没有该模型，请刷新模型列表。', 404)
  const task = toolRequest(model, body)
  if (!task) return problem('请检查输入格式和长度。', 422)
  try {
    const response = await fetchUpstream(service.base + task.path, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${service.key}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(task.data),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(50_000)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      return problem(
        `NVIDIA 返回 HTTP ${response.status}。请检查模型权限或稍后重试。`,
        response.status
      )
    }
    const result = await response.json()
    if (model.kind === 'embedding') {
      const vector = result?.data?.[0]?.embedding
      if (Array.isArray(vector) && vector.length && vector.every(Number.isFinite)) {
        return json({ vector })
      }
    } else {
      const text = result?.choices?.[0]?.message?.content
      if (typeof text === 'string' && text.trim()) return json({ result: text })
    }
    return problem('NVIDIA 未返回有效的结果。', 502)
  } catch (error) {
    return error?.name === 'TimeoutError'
      ? problem('NVIDIA 请求超时，请稍后重试。', 504)
      : problem('暂时无法连接 NVIDIA。', 502)
  }
}
