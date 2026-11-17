import { seedContent, validateContent } from './study-content.mjs'

const cookieName = '__Host-sqrs-admin'
const sessionSeconds = 8 * 60 * 60
const maxBytes = 800_000
const encoder = new TextEncoder()
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (value) => value.toString(16).padStart(2, '0')).join('')

function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })
}
const problem = (status, error) => json({ error }, status)
const goodSecret = (secret) => typeof secret === 'string' && secret.length >= 32

function equal(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function sign(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode('sqrs-admin:v1:' + value)))
}

async function isAdmin(request, secret) {
  if (!goodSecret(secret)) return false
  const token = request.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .find((part) => part.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
  const match = /^(\d{10}):([a-z0-9-]{36}):([a-f0-9]{64})$/.exec(token ?? '')
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false
  return equal(match[3], await sign(secret, `${match[1]}:${match[2]}`))
}

function cookie(value, age) {
  return `${cookieName}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`
}

class InputError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function readJson(request, limit) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) {
    throw new InputError(415, '请使用 JSON 提交')
  }
  if (!request.body) throw new InputError(400, '缺少请求内容')
  if (Number(request.headers.get('Content-Length')) > limit)
    throw new InputError(413, '请求内容过大')
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let data = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new InputError(413, '请求内容过大')
      }
      data += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(data + decoder.decode())
  } catch {
    throw new InputError(400, 'JSON 格式错误')
  }
}

async function readLatest(db) {
  if (!db) return { revision: 0, content: seedContent() }
  const row = await db.prepare('SELECT revision, payload FROM sqrs_study WHERE id = 1').first()
  return row
    ? { revision: row.revision, content: JSON.parse(row.payload) }
    : { revision: 0, content: seedContent() }
}

export async function handleStudy(request, env) {
  const url = new URL(request.url)
  const path = url.pathname
  const method = request.method
  if (path === '/api/study') {
    if (method !== 'GET') return problem(405, '公开接口只允许读取')
    try {
      const { content } = await readLatest(env.STUDY_DB)
      return json(content)
    } catch {
      return problem(503, '书房数据库暂时不可用')
    }
  }

  const secret = env.STUDY_ADMIN_TOKEN
  if (
    !['/api/study-admin/login', '/api/study-admin/logout', '/api/study-admin/content'].includes(
      path
    )
  ) {
    return problem(404, '接口不存在')
  }
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    return problem(403, '请求来源无效')
  }
  if (path === '/api/study-admin/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) })
  }
  if (!goodSecret(secret)) return problem(503, '请在 Cloudflare 配置站长登录密钥')
  try {
    if (path === '/api/study-admin/login' && method === 'POST') {
      const data = await readJson(request, 4096)
      if (
        typeof data?.token !== 'string' ||
        !equal(await sign(secret, data.token), await sign(secret, secret))
      ) {
        return problem(401, '登录密钥无效')
      }
      const stamp = `${Math.floor(Date.now() / 1000) + sessionSeconds}:${crypto.randomUUID()}`
      return json({ ok: true }, 200, {
        'Set-Cookie': cookie(`${stamp}:${await sign(secret, stamp)}`, sessionSeconds),
      })
    }
    if (path !== '/api/study-admin/content' || !['GET', 'PUT'].includes(method)) {
      return problem(405, '请求方法无效')
    }
    if (!(await isAdmin(request, secret))) return problem(401, '请先登录站长后台')
    if (!env.STUDY_DB) return problem(503, '请在 Cloudflare 绑定书房数据库 STUDY_DB')
    if (method === 'GET') return json(await readLatest(env.STUDY_DB))

    const data = await readJson(request, maxBytes)
    if (!Number.isSafeInteger(data?.revision) || data.revision < 0)
      return problem(400, '缺少有效的内容版本')
    let content
    try {
      content = validateContent(data.content)
    } catch (error) {
      return problem(400, error.message)
    }
    const payload = JSON.stringify(content)
    if (encoder.encode(payload).length > maxBytes) return problem(413, '书房内容超过 800 KB')
    const save =
      data.revision === 0
        ? env.STUDY_DB.prepare(
            'INSERT OR IGNORE INTO sqrs_study (id, revision, payload) VALUES (1, 1, ?)'
          ).bind(payload)
        : env.STUDY_DB.prepare(
            'UPDATE sqrs_study SET revision = revision + 1, payload = ? WHERE id = 1 AND revision = ?'
          ).bind(payload, data.revision)
    const result = await save.run()
    if (result.meta.changes !== 1)
      return problem(409, '内容已在其他窗口发布。请导出未发布的改动，再重新载入')
    return json({ revision: data.revision + 1, content })
  } catch (error) {
    if (error instanceof InputError) return problem(error.status, error.message)
    return problem(503, '后台暂时不可用，请检查书房数据库及迁移状态')
  }
}
