import { isLocalChat } from '../../app/basePath.js'
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { createId } from '../../utils/id.js'
import { toSessionSummary, type Session, type SessionSummary } from './types.js'

/** IndexedDB 存储结构版本；新增或调整存储、索引时递增。 */
const DB_VERSION = 13

/** 文件原件按附件的本地 id 存储，所有引用同一 id 的消息共用一份；用于缩略图、打开查看，以及没有 serverId 时补传。 */
export type StoredFile = {
  id: string
  blob: Blob
}
type FileRecord = StoredFile | { id: string; bytes: ArrayBuffer; type: string }

/** 文件引用留在摘要中，删除会话时通过索引判断原件是否仍被引用。 */
type StoredSessionSummary = SessionSummary & { fileIds: string[] }

export type CloudHistoryMark = {
  id: string
  revision: string | null
  change: string | null
}

export type StoredDraft = {
  id: string
  revision: string
  text: string
  allowReading: boolean
  attachments: { id: string; file: File }[]
}

interface ChatDB extends DBSchema {
  drafts: { key: string; value: StoredDraft }
  /** 当前使用的会话，界面读写都在这里 */
  sessions: { key: string; value: Session }
  sessionSummaries: {
    key: string
    value: StoredSessionSummary
    indexes: { fileIds: string }
  }
  /** 当前使用的文件原件 */
  files: { key: string; value: FileRecord }
  cloudHistory: { key: string; value: CloudHistoryMark }
  /**
   * 历史导入的暂存：导入过程中会话与原件只写入这两个存储，`sessions` / `files` 保持不变；
   * 全部校验通过后在一个事务中替换正式数据并清空暂存，失败时只清空暂存。
   */
  sessionsStaging: { key: string; value: Session }
  filesStaging: { key: string; value: FileRecord }
}

let dbPromise: Promise<IDBPDatabase<ChatDB>> | null = null

const storedSummary = (session: Session): StoredSessionSummary => ({
  ...toSessionSummary(session),
  fileIds: [
    ...new Set(
      session.messages.flatMap((message) =>
        message.role === 'user' ? message.files.map((file) => file.id) : []
      )
    ),
  ],
})

const abortTransaction = (tx: { abort(): void }) => {
  try {
    tx.abort()
  } catch {
    // 事务已因请求失败中止。
  }
}

// 每个操作拿到连接后立即创建事务；IndexedDB 按创建顺序执行范围重叠的事务，读取总能看到之前发起的写入。
const getDB = () =>
  (dbPromise ??= openDB<ChatDB>(isLocalChat ? 'sqrs-chat-local' : 'chat-demo', DB_VERSION, {
    blocking(_currentVersion, _nextVersion, event) {
      if (event.target instanceof IDBDatabase) {
        event.target.close()
      }
      dbPromise = null
    },
    upgrade(db, _oldVersion, _newVersion, tx) {
      // 初始化当前格式需要的存储与索引，不迁移旧消息。
      for (const name of [
        'sessions',
        'files',
        'sessionsStaging',
        'filesStaging',
        'cloudHistory',
        'drafts',
      ] as const) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' })
        }
      }
      const summaries = db.objectStoreNames.contains('sessionSummaries')
        ? tx.objectStore('sessionSummaries')
        : db.createObjectStore('sessionSummaries', { keyPath: 'id' })
      if (!summaries.indexNames.contains('fileIds')) {
        summaries.createIndex('fileIds', 'fileIds', { multiEntry: true })
      }
    },
  }).catch((error: unknown) => {
    // 打开失败后允许界面重试，避免一直复用已拒绝的 Promise。
    dbPromise = null
    throw error
  }))

export const loadSessionSummaries = async (): Promise<SessionSummary[]> =>
  (await (await getDB()).getAll('sessionSummaries')).map(toSessionSummary)

export const loadSession = async (id: string): Promise<Session | undefined> =>
  (await getDB()).get('sessions', id)

export const loadDrafts = async () => (await getDB()).getAll('drafts')

export const writeDraft = async (id: string, draft?: StoredDraft) => {
  const db = await getDB()
  if (draft) {
    await db.put('drafts', draft)
  } else {
    await db.delete('drafts', id)
  }
}

const markCloudChange = async (
  store: {
    get(id: string): Promise<CloudHistoryMark | undefined>
    put(value: CloudHistoryMark): Promise<string>
  },
  id: string
) => {
  const previous = await store.get(id)
  await store.put({ id, revision: previous?.revision ?? null, change: createId() })
}

export const saveSession = async (
  session: Session,
  files: StoredFile[] = [],
  canRetry = () => true,
  submittedDraft?: Pick<StoredDraft, 'id' | 'revision'>
) => {
  const summary = storedSummary(session)
  const db = await getDB()
  const write = async (originals: FileRecord[]) => {
    const tx = db.transaction(
      ['sessions', 'sessionSummaries', 'files', 'cloudHistory', 'drafts'],
      'readwrite'
    )
    await Promise.all([
      (async () => {
        try {
          for (const file of originals) {
            await tx.objectStore('files').put(file)
          }
          await tx.objectStore('sessions').put(session)
          await tx.objectStore('sessionSummaries').put(summary)
          await markCloudChange(tx.objectStore('cloudHistory'), session.id)
          if (submittedDraft) {
            const drafts = tx.objectStore('drafts')
            if ((await drafts.get(submittedDraft.id))?.revision === submittedDraft.revision) {
              await drafts.delete(submittedDraft.id)
            }
          }
        } catch (error) {
          abortTransaction(tx)
          throw error
        }
      })(),
      tx.done,
    ])
  }
  try {
    await write(files)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'UnknownError' && files.length)) {
      throw error
    }
    // WebKit may reject Blob/File records. Retry the same atomic write using their original bytes.
    const originals = await Promise.all(
      files.map(async ({ id, blob }) => ({ id, bytes: await blob.arrayBuffer(), type: blob.type }))
    )
    if (!canRetry()) {
      return false
    }
    await write(originals)
  }
  return true
}

/** 未打开的会话也可重命名，只读取该会话，原子更新详情和列表。 */
export const renameSession = async (id: string, title: string): Promise<void> => {
  const tx = (await getDB()).transaction(
    ['sessions', 'sessionSummaries', 'cloudHistory'],
    'readwrite'
  )
  await Promise.all([
    (async () => {
      try {
        const sessions = tx.objectStore('sessions')
        const session = await sessions.get(id)
        if (session) {
          session.title = title
          await sessions.put(session)
          await tx.objectStore('sessionSummaries').put(storedSummary(session))
          await markCloudChange(tx.objectStore('cloudHistory'), id)
        }
      } catch (error) {
        abortTransaction(tx)
        throw error
      }
    })(),
    tx.done,
  ])
}

/** 删除会话，仅清理已无会话引用的本地原件；远端文件不删。 */
export const deleteSession = async (sessionId: string): Promise<void> => {
  const tx = (await getDB()).transaction(
    ['sessions', 'sessionSummaries', 'files', 'cloudHistory', 'drafts'],
    'readwrite'
  )
  await Promise.all([
    (async () => {
      try {
        const summaries = tx.objectStore('sessionSummaries')
        const summary = await summaries.get(sessionId)
        await tx.objectStore('sessions').delete(sessionId)
        await summaries.delete(sessionId)
        await tx.objectStore('drafts').delete('session:' + sessionId)
        await markCloudChange(tx.objectStore('cloudHistory'), sessionId)
        for (const id of summary?.fileIds ?? []) {
          if ((await summaries.index('fileIds').count(id)) === 0) {
            await tx.objectStore('files').delete(id)
          }
        }
      } catch (error) {
        abortTransaction(tx)
        throw error
      }
    })(),
    tx.done,
  ])
}

const putFiles = async (store: 'files' | 'filesStaging', files: StoredFile[]) => {
  const tx = (await getDB()).transaction(store, 'readwrite')
  await Promise.all([...files.map((file) => tx.store.put(file)), tx.done])
}

export const saveFiles = (files: StoredFile[]): Promise<void> => putFiles('files', files)

export const loadFile = async (id: string): Promise<Blob | undefined> => {
  const file = await (await getDB()).get('files', id)
  return file && ('blob' in file ? file.blob : new Blob([file.bytes], { type: file.type }))
}

/** 清空导入暂存：开始导入前清除上次中断（如关闭页面）遗留的数据，导入失败后清除本次写入。 */
export const clearStaging = async (): Promise<void> => {
  const tx = (await getDB()).transaction(['sessionsStaging', 'filesStaging'], 'readwrite')
  await Promise.all([
    tx.objectStore('sessionsStaging').clear(),
    tx.objectStore('filesStaging').clear(),
    tx.done,
  ])
}

export const addStagingSession = async (session: Session): Promise<void> => {
  await (await getDB()).add('sessionsStaging', session)
}

export const saveStagingFiles = (files: StoredFile[]): Promise<void> =>
  putFiles('filesStaging', files)

/** 图片位于会话 JSON 之后；全部读完后回填具体 MIME，保留归档给出的 isImage 标识。 */
export const updateStagingFileTypes = async (types: ReadonlyMap<string, string>): Promise<void> => {
  const tx = (await getDB()).transaction('sessionsStaging', 'readwrite')
  await Promise.all([
    (async () => {
      for (let cursor = await tx.store.openCursor(); cursor; cursor = await cursor.continue()) {
        const session = cursor.value
        let changed = false
        for (const message of session.messages) {
          if (message.role !== 'user') {
            continue
          }
          for (const file of message.files) {
            const type = types.get(file.id) || file.mimeType
            if (file.mimeType !== type) {
              file.mimeType = type
              changed = true
            }
          }
        }
        if (changed) {
          await cursor.update(session)
        }
      }
    })(),
    tx.done,
  ])
}

/**
 * 导入完成后用暂存替换正式数据：同一事务中替换会话、摘要和原件，并清空暂存。
 * 逐条游标复制，同一时间只读取一条记录；事务失败时整体回滚，正式数据不变。
 */
export type HistoryImportMode = 'merge' | 'replace'

export const commitStaging = async (mode: HistoryImportMode): Promise<SessionSummary[]> => {
  const summaries: SessionSummary[] = []
  const tx = (await getDB()).transaction(
    [
      'sessions',
      'sessionSummaries',
      'files',
      'sessionsStaging',
      'filesStaging',
      'cloudHistory',
      'drafts',
    ],
    'readwrite'
  )
  const move = async (from: 'sessionsStaging' | 'filesStaging', to: 'sessions' | 'files') => {
    try {
      const target = tx.objectStore(to)
      if (mode === 'replace') {
        await target.clear()
        if (to === 'sessions') {
          await tx.objectStore('sessionSummaries').clear()
          await tx.objectStore('cloudHistory').clear()
          await tx.objectStore('drafts').clear()
        }
      }
      for (
        let cursor = await tx.objectStore(from).openCursor();
        cursor;
        cursor = await cursor.continue()
      ) {
        const value = cursor.value
        if (
          mode === 'merge' &&
          to === 'sessions' &&
          ((await target.getKey(value.id)) !== undefined ||
            (await tx.objectStore('cloudHistory').getKey(value.id)) !== undefined ||
            (await tx.objectStore('drafts').getKey('session:' + value.id)) !== undefined)
        ) {
          value.id = createId()
        }
        if (mode === 'merge') {
          await target.add(value)
        } else {
          await target.put(value)
        }
        if (to === 'sessions') {
          const summary = storedSummary(value as Session)
          await tx.objectStore('sessionSummaries').put(summary)
          summaries.push(toSessionSummary(summary))
        }
      }
      await tx.objectStore(from).clear()
    } catch (error) {
      // 同步抛出的错误不会让事务自动回滚，需显式中止，避免只提交清空和部分移入。
      abortTransaction(tx)
      throw error
    }
  }
  await Promise.all([move('sessionsStaging', 'sessions'), move('filesStaging', 'files'), tx.done])
  // 直接返回本次提交的列表，调用方无需在替换成功后再发起可能失败的读取。
  return summaries
}

export const listCloudMarks = async () => (await getDB()).getAll('cloudHistory')

export async function readCloudLocal(id: string) {
  const tx = (await getDB()).transaction(['sessions', 'cloudHistory'], 'readonly')
  const [session, mark] = await Promise.all([
    tx.objectStore('sessions').get(id),
    tx.objectStore('cloudHistory').get(id),
    tx.done,
  ])
  return { session, mark }
}

const sameCloudMark = (a?: CloudHistoryMark, b?: CloudHistoryMark) =>
  a?.revision === b?.revision && a?.change === b?.change

export async function acknowledgeCloudWrite(
  id: string,
  previous: CloudHistoryMark | undefined,
  revision: string
) {
  const tx = (await getDB()).transaction('cloudHistory', 'readwrite')
  const current = await tx.store.get(id)
  if ((current?.revision ?? null) === (previous?.revision ?? null)) {
    await tx.store.put({
      id,
      revision,
      change: sameCloudMark(previous, current) ? null : (current?.change ?? null),
    })
  }
  await tx.done
}

export async function applyCloudSession(
  id: string,
  previous: CloudHistoryMark | undefined,
  revision: string,
  remote: Session | null,
  preserveLocal: boolean
) {
  const tx = (await getDB()).transaction(
    ['sessions', 'sessionSummaries', 'files', 'cloudHistory'],
    'readwrite'
  )
  const marks = tx.objectStore('cloudHistory')
  const sessions = tx.objectStore('sessions')
  const summaries = tx.objectStore('sessionSummaries')
  try {
    const current = await marks.get(id)
    if (!sameCloudMark(current, previous)) {
      await tx.done
      return undefined
    }
    const local = await sessions.get(id)
    const copy =
      local && preserveLocal
        ? { ...local, id: createId(), title: (local.title || '对话') + '（本机版本）' }
        : undefined
    if (copy) {
      await sessions.put(copy)
      await summaries.put(storedSummary(copy))
      await markCloudChange(marks, copy.id)
    }
    const filesByMessage = new Map(
      local?.messages.flatMap((message) =>
        message.role === 'user' ? [[message.id, message.files] as const] : []
      )
    )
    const session = remote
      ? {
          ...remote,
          messages: remote.messages.map((message) =>
            message.role === 'user'
              ? { ...message, files: filesByMessage.get(message.id) ?? [] }
              : message
          ),
        }
      : null
    if (session) {
      await sessions.put(session)
      await summaries.put(storedSummary(session))
    } else {
      const summary = await summaries.get(id)
      await sessions.delete(id)
      await summaries.delete(id)
      for (const fileId of summary?.fileIds ?? []) {
        if ((await summaries.index('fileIds').count(fileId)) === 0) {
          await tx.objectStore('files').delete(fileId)
        }
      }
    }
    await marks.put({ id, revision, change: null })
    await tx.done
    return { copy, session }
  } catch (error) {
    abortTransaction(tx)
    await tx.done.catch(() => {})
    throw error
  }
}

/** 本地存储失败不打断对话，只在控制台留痕 */
export const reportStorageError = (action: string) => (error: unknown) => {
  // eslint-disable-next-line no-console
  console.error(`[storage] ${action} failed`, error)
}
