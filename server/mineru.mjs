import { MINERU_MAX_PDF_BYTES } from '../src/services/mineru.ts'
import { fetchUpstream } from './upstream-fetch.mjs'

const api = 'https://mineru.net/api/v4'
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const states = new Set(['waiting-file', 'pending', 'running', 'converting', 'done', 'failed'])
const uploadHosts = new Set([
  'mineru.oss-cn-shanghai.aliyuncs.com',
  'mineru.oss-accelerate.aliyuncs.com',
  'mineru.oss-accelerate-overseas.aliyuncs.com',
])
const resultHosts = new Set(['cdn-mineru.openxlab.org.cn', ...uploadHosts])
const noStore = { 'Cache-Control': 'private, no-store' }
const json = (data, status = 200) => Response.json(data, { status, headers: noStore })

class MineruError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function resultUrl(value, hosts) {
  let url
  try {
    if (typeof value === 'string') url = new URL(value)
  } catch {
    // Report an upstream response error below.
  }
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !hosts.has(url.hostname)
  ) {
    throw new MineruError(502, 'MinerU 返回了无效的文件地址。')
  }
  return url.href
}

async function mineruApi(path, key, signal, payload) {
  const response = await fetchUpstream(api + path, {
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    ...(payload ? { method: 'POST', body: JSON.stringify(payload) } : {}),
  })
  const data = await response.json().catch(() => null)
  if (response.ok && data?.code === 0 && data.data) return data.data
  if (
    [401, 403].includes(response.status) ||
    /token|unauthori[sz]ed|鉴权|认证|令牌/i.test(data?.msg ?? '')
  ) {
    throw new MineruError(503, 'MinerU 密钥不可用或已过期。')
  }
  if (response.status === 429) throw new MineruError(429, 'MinerU 请求过多，请稍后重试。')
  const code = Number.isInteger(data?.code) ? `（代码 ${data.code}）` : ''
  throw new MineruError(502, `MinerU 未能处理请求${code}。`)
}

async function submit(request, key, url) {
  const name = url.searchParams.get('name') ?? ''
  if (!/^[^/\\\u0000-\u001f\u007f]{1,150}\.pdf$/iu.test(name)) {
    throw new MineruError(400, '请选择 PDF 文件。')
  }
  const length = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(length) || length < 5) {
    throw new MineruError(400, '上传的 PDF 为空或文件大小不可用。')
  }
  if (length > MINERU_MAX_PDF_BYTES) throw new MineruError(413, '单个 PDF 最大 32 MB。')
  const pdf = await request.blob()
  if (pdf.size !== length || (await pdf.slice(0, 5).text()) !== '%PDF-') {
    throw new MineruError(400, '读取失败或文件不是有效的 PDF。')
  }
  const result = await mineruApi('/file-urls/batch', key, request.signal, {
    files: [{ name, is_ocr: true }],
    model_version: 'vlm',
    enable_formula: true,
    enable_table: true,
    extra_formats: ['latex'],
  })
  if (!idPattern.test(result.batch_id)) throw new MineruError(502, 'MinerU 未返回有效的任务编号。')
  const response = await fetchUpstream(resultUrl(result.file_urls?.[0], uploadHosts), {
    method: 'PUT',
    body: pdf.slice(),
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(75_000)]),
  })
  await response.body?.cancel().catch(() => {})
  if (!response.ok) throw new MineruError(502, '未能把 PDF 上传到 MinerU，请重试。')
  return json({ id: result.batch_id, state: 'pending' }, 202)
}

async function taskStatus(request, key, id, archive) {
  if (!idPattern.test(id)) throw new MineruError(400, 'MinerU 任务编号无效。')
  const result = await mineruApi(`/extract-results/batch/${id}`, key, request.signal)
  const task = result.extract_result?.[0]
  const state = task?.state ?? 'pending'
  if (!states.has(state)) throw new MineruError(502, 'MinerU 返回了未知的处理状态。')
  if (!archive) return json({ id, state })
  if (state !== 'done') throw new MineruError(409, '识别文件尚未就绪。')
  const response = await fetchUpstream(resultUrl(task.full_zip_url, resultHosts), {
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]),
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {})
    throw new MineruError(502, '暂时无法下载 MinerU 结果包，请重试。')
  }
  return new Response(response.body, {
    headers: {
      ...noStore,
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="mineru-output.zip"',
      'X-Content-Type-Options': 'nosniff',
      ...(response.headers.get('content-length')
        ? { 'Content-Length': response.headers.get('content-length') }
        : {}),
    },
  })
}

export async function runMineruTool(request, env, url) {
  const key = env.MINERU_API_KEY?.trim()
  const id = url.searchParams.get('id')
  if (request.method === 'GET' && id === null) return json({ enabled: Boolean(key) })
  try {
    if (!key) throw new MineruError(503, '请在 Cloudflare 配置 MINERU_API_KEY。')
    if (request.method === 'POST') return await submit(request, key, url)
    if (request.method === 'GET')
      return await taskStatus(request, key, id, url.searchParams.has('archive'))
    throw new MineruError(405, '请求方法无效。')
  } catch (error) {
    if (error instanceof MineruError)
      return json({ error: { message: error.message } }, error.status)
    if (error?.name === 'TimeoutError')
      return json({ error: { message: 'MinerU 请求超时，请重试。' } }, 504)
    return json({ error: { message: '暂时无法连接 MinerU，请稍后重试。' } }, 502)
  }
}
