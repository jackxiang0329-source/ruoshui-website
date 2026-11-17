import { fetchUpstream } from './upstream-fetch.mjs'
import { compatibleConnections } from './compatible-models.mjs'
import { readJson } from './gateway.mjs'

const noStore = { 'Cache-Control': 'private, no-store' }
const json = (data, status = 200) => Response.json(data, { status, headers: noStore })
const problem = (message, status) => json({ error: { message } }, status)

function taskPayload(kind, body) {
  if (kind === 'ocr') {
    const { document } = body
    if (
      typeof document !== 'string' ||
      document.length > 11_200_000 ||
      !/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/]+={0,2}$/.test(document)
    )
      return null
    const file = document.startsWith('data:application/pdf;')
      ? { type: 'document_url', document_url: document }
      : { type: 'image_url', image_url: document }
    return { path: '/ocr', data: { document: file, include_image_base64: false } }
  }
  if (kind === 'speech') {
    const input = typeof body.input === 'string' ? body.input.trim() : ''
    return input && input.length <= 4096
      ? { path: '/audio/speech', data: { input, response_format: 'mp3' } }
      : null
  }
  if (kind === 'decision') {
    const state = typeof body.input === 'string' ? body.input.trim() : ''
    const instructions = typeof body.question === 'string' ? body.question.trim() : ''
    return state && state.length <= 32000 && instructions && instructions.length <= 2048
      ? {
          path: '/systemone',
          data: { state, questions: { result: { type: 'noul', instructions } } },
        }
      : null
  }
  return null
}

export async function runAmdTool(request, env) {
  if (request.method !== 'POST') return problem('Method not allowed', 405)
  let body
  try {
    body = await readJson(request)
  } catch (error) {
    return problem(error.message, error.status ?? 400)
  }
  if (typeof body?.route !== 'string' || !/^amd-(lab|cn)-[0-9a-f]{24}$/.test(body.route)) {
    return problem('请选择已接入的 AMD 工具模型。', 400)
  }
  const [service] = await compatibleConnections(env, { routeId: body.route })
  const model = service.models.find(({ id }) => id === body.route)
  if (!model) return problem('当前 AMD 目录没有该模型，请刷新模型列表。', 404)
  const task = taskPayload(model.kind, body)
  if (!task) return problem('输入格式、长度或模型不适用。', 422)
  try {
    const response = await fetchUpstream(service.base + task.path, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${service.key}`,
        'Content-Type': 'application/json',
        Accept: model.kind === 'speech' ? 'audio/mpeg' : 'application/json',
      },
      body: JSON.stringify({ model: model.model, ...task.data }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      return problem(
        `${service.label} 返回 HTTP ${response.status}，请检查模型权限和剩余额度。`,
        response.status
      )
    }
    if (model.kind === 'speech') {
      const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
      if (response.body && ['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(type)) {
        return new Response(response.body, {
          headers: {
            ...noStore,
            'Content-Type': 'audio/mpeg',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }
      await response.body?.cancel()
      return problem('AMD 未返回音频文件。', 502)
    }
    const result = await response.json()
    if (model.kind === 'ocr' && Array.isArray(result?.pages)) {
      return json({ result: result.pages.map((page) => page?.markdown ?? '').join('\n\n') })
    }
    if (model.kind === 'decision' && result?.answers?.result) {
      return json({ result: JSON.stringify(result.answers.result, null, 2) })
    }
    return problem('AMD 返回的结果格式有误。', 502)
  } catch (error) {
    return error?.name === 'TimeoutError'
      ? problem('AMD 模型处理超时，请稍后重试。', 504)
      : problem('AMD 暂时无法连接，请稍后重试。', 502)
  }
}
