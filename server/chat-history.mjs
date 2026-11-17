const base = 'api/history'
const identifier = /^[A-Za-z0-9_-]{1,120}$/
const pageSize = 200
const maxBytes = 1_500_000
const createHistoryTable = `CREATE TABLE IF NOT EXISTS sqrs_chat_history (
  id TEXT PRIMARY KEY,
  revision TEXT NOT NULL,
  payload TEXT,
  deleted INTEGER NOT NULL CHECK (deleted IN (0, 1))
)`
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const invalid = () => json({ error: { message: '对话同步数据格式无效。' } }, 400)

async function readLimited(request) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let value = ''
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) return value + decoder.decode()
      bytes += part.value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return null
      }
      value += decoder.decode(part.value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value)

function validSession(session, id) {
  return (
    isObject(session) &&
    session.id === id &&
    typeof session.title === 'string' &&
    Number.isFinite(session.createdAt) &&
    Number.isFinite(session.updatedAt) &&
    Array.isArray(session.messages) &&
    session.messages.every(
      (message) =>
        isObject(message) &&
        typeof message.id === 'string' &&
        Number.isFinite(message.createdAt) &&
        (message.role === 'user'
          ? typeof message.content === 'string' &&
            Array.isArray(message.files) &&
            message.files.every((file) => isObject(file) && typeof file.id === 'string')
          : message.role === 'assistant' &&
            Array.isArray(message.blocks) &&
            message.blocks.every((block) => isObject(block) && typeof block.type === 'string'))
    )
  )
}

export async function handleChatHistory(request, url, path, db) {
  if (path === base && request.method === 'GET') {
    const after = url.searchParams.get('after') ?? ''
    if (after && !identifier.test(after)) return invalid()
    const list = () =>
      db
        .prepare(
          'SELECT id, revision, deleted FROM sqrs_chat_history WHERE id > ? ORDER BY id LIMIT ?'
        )
        .bind(after, pageSize + 1)
        .all()
    let listing
    try {
      listing = await list()
    } catch (cause) {
      if (!(cause instanceof Error) || !/no such table:\s*sqrs_chat_history/i.test(cause.message)) {
        throw cause
      }
      await db.prepare(createHistoryTable).run()
      listing = await list()
    }
    const { results } = listing
    const entries = results.slice(0, pageSize)
    return json({ entries, next: results.length > pageSize ? entries.at(-1).id : null })
  }

  const id = path.slice(base.length + 1)
  if (!path.startsWith(base + '/') || !identifier.test(id)) return invalid()
  if (request.method === 'GET') {
    const row = await db
      .prepare('SELECT revision, payload, deleted FROM sqrs_chat_history WHERE id = ?')
      .bind(id)
      .first()
    if (!row) return json({ error: { message: '未找到云端对话。' } }, 404)
    return json({ revision: row.revision, session: row.deleted ? null : JSON.parse(row.payload) })
  }

  if (request.method !== 'PUT') return json({ error: { message: 'Method not allowed' } }, 405)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return invalid()
  let update
  try {
    const source = await readLimited(request)
    if (source === null) return json({ error: { message: '这条对话超过单次同步大小。' } }, 413)
    update = JSON.parse(source)
  } catch {
    return invalid()
  }
  if (
    !isObject(update) ||
    !(update.base === null || (typeof update.base === 'string' && identifier.test(update.base)))
  ) {
    return invalid()
  }
  if (update.session === null ? update.base === null : !validSession(update.session, id)) {
    return invalid()
  }
  const revision = crypto.randomUUID()
  const payload = update.session === null ? null : JSON.stringify(update.session)
  const deleted = update.session === null ? 1 : 0
  const result = await (
    update.base === null
      ? db
          .prepare(
            'INSERT INTO sqrs_chat_history (id, revision, payload, deleted) VALUES (?, ?, ?, 0) ON CONFLICT(id) DO NOTHING'
          )
          .bind(id, revision, payload)
      : db
          .prepare(
            'UPDATE sqrs_chat_history SET revision = ?, payload = ?, deleted = ? WHERE id = ? AND revision = ?'
          )
          .bind(revision, payload, deleted, id, update.base)
  ).run()
  if (!result.meta.changes) return json({ error: { message: '云端版本已更新。' } }, 409)
  return json({ revision })
}
