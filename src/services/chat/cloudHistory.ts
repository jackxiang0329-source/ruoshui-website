import { appUrl, isLocalChat } from '../../app/basePath.js'
import { ApiError, request } from '../api/client.js'
import { refreshCloudHistorySetting, useCloudHistory } from './cloudHistorySettings.js'
import {
  acknowledgeCloudWrite,
  listCloudMarks,
  loadSessionSummaries,
  readCloudLocal,
} from './db.js'
import { canSyncSession, receiveCloudSession, useChatStore } from './store.js'
import type { Session } from './types.js'

type Entry = { id: string; revision: string; deleted: number }
type CloudRecord = { revision: string; session: Session | null }

let pending: Promise<void> | undefined
let active: AbortController | undefined
let pendingChanges = false

// Provider-side attachment IDs are scoped to the provider and are unusable on another device.
function portable(session: Session): Session {
  return {
    ...session,
    messages: session.messages.map((message) =>
      message.role === 'user' ? { ...message, files: [] } : message
    ),
  }
}

const api = (path: string, signal: AbortSignal, options?: RequestInit) =>
  request(appUrl('api/history' + path), {
    cache: 'no-store',
    ...options,
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })

async function readIndex(signal: AbortSignal) {
  const rows = new Map<string, Entry>()
  let after: string | null = null
  do {
    const response = await api(after ? '?after=' + encodeURIComponent(after) : '', signal)
    const result = (await response.json()) as { entries: Entry[]; next: string | null }
    for (const row of result.entries) {
      rows.set(row.id, row)
    }
    after = result.next
  } while (after)
  return rows
}

async function runSync(signal: AbortSignal) {
  const [remote, summaries, marks] = await Promise.all([
    readIndex(signal),
    loadSessionSummaries(),
    listCloudMarks(),
  ])
  const saved = new Map(marks.map((mark) => [mark.id, mark]))
  const localIds = new Set(summaries.map(({ id }) => id))
  const ids = new Set([
    ...remote.keys(),
    ...summaries.map(({ id }) => id),
    ...marks.map(({ id }) => id),
  ])
  let conflicts = 0
  let oversized = 0
  for (const id of ids) {
    signal.throwIfAborted()
    if (!canSyncSession(id)) {
      continue
    }
    const remoteHead = remote.get(id)
    const known = saved.get(id)
    if (
      remoteHead?.revision &&
      remoteHead.revision === known?.revision &&
      !known.change &&
      localIds.has(id) !== Boolean(remoteHead.deleted)
    ) {
      continue
    }
    const { session, mark } = await readCloudLocal(id)
    const dirty = Boolean(mark?.change || (session && !mark?.revision))
    const path = '/' + encodeURIComponent(id)
    const missingCopy = remoteHead && !dirty && Boolean(session) === Boolean(remoteHead.deleted)
    if (remoteHead && (remoteHead.revision !== mark?.revision || missingCopy)) {
      const response = await api(path, signal)
      const record = (await response.json()) as CloudRecord
      signal.throwIfAborted()
      if (record.revision === mark?.revision && Boolean(record.session) === Boolean(session)) {
        pendingChanges = true
        continue
      }
      const differs =
        session &&
        JSON.stringify(portable(session)) !==
          JSON.stringify(record.session ? portable(record.session) : null)
      const copied = await receiveCloudSession(
        id,
        mark,
        record.revision,
        record.session ? portable(record.session) : null,
        Boolean(dirty && differs)
      )
      if (copied) {
        conflicts++
      }
      continue
    }
    if ((!dirty && remoteHead) || (!session && !remoteHead)) {
      continue
    }
    try {
      const response = await api(path, signal, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base: remoteHead?.revision ?? null,
          session: session ? portable(session) : null,
        }),
      })
      const { revision } = (await response.json()) as Pick<Entry, 'revision'>
      signal.throwIfAborted()
      await acknowledgeCloudWrite(id, mark, revision)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        pendingChanges = true
      } else if (cause instanceof ApiError && cause.status === 413) {
        oversized++
      } else {
        throw cause
      }
    }
  }
  return { conflicts, oversized }
}

export function syncCloudHistory(): Promise<void> {
  const settings = useCloudHistory.getState()
  const chat = useChatStore.getState()
  if (isLocalChat || !settings.enabled || !chat.ready || chat.importingHistory) {
    return Promise.resolve()
  }
  if (pending) {
    pendingChanges = true
    return pending
  }
  const job = new AbortController()
  active = job
  useCloudHistory.setState({ syncing: true, error: '' })
  const task = runSync(job.signal)
    .then(({ conflicts, oversized }) => {
      if (!job.signal.aborted) {
        useCloudHistory.setState((state) => ({
          syncedAt: Date.now(),
          conflicts: state.conflicts + conflicts,
          error: oversized ? `${oversized} 条对话超过单条同步大小，仍保存在本机。` : '',
        }))
      }
    })
    .catch(() => {
      if (!job.signal.aborted) {
        useCloudHistory.setState({ error: '同步暂时无法完成，网络恢复后会重试。' })
      }
    })
    .finally(() => {
      pending = undefined
      active = undefined
      useCloudHistory.setState({ syncing: false })
      if (pendingChanges) {
        pendingChanges = false
        window.setTimeout(() => void syncCloudHistory(), 800)
      }
    })
  pending = task
  return task
}

export function bindCloudHistory() {
  if (!__PRIVATE_CHAT__ || isLocalChat) {
    return undefined
  }
  let timer = 0
  const queue = () => {
    window.clearTimeout(timer)
    if (document.visibilityState === 'visible' && useCloudHistory.getState().enabled) {
      timer = window.setTimeout(() => void syncCloudHistory(), 900)
    }
  }
  const unsubscribe = useCloudHistory.subscribe((state, previous) => {
    if (state.enabled !== previous.enabled) {
      if (!state.enabled) {
        active?.abort()
      }
      queue()
    }
  })
  const watchChat = useChatStore.subscribe((state, previous) => {
    if (state.importingHistory && !previous.importingHistory) {
      active?.abort()
    }
    if (
      state.ready !== previous.ready ||
      state.sessions !== previous.sessions ||
      state.streaming !== previous.streaming ||
      state.importingHistory !== previous.importingHistory
    ) {
      queue()
    }
  })
  const interval = window.setInterval(queue, 30000)
  document.addEventListener('visibilitychange', queue)
  window.addEventListener('online', queue)
  window.addEventListener('storage', refreshCloudHistorySetting)
  queue()
  return () => {
    unsubscribe()
    watchChat()
    document.removeEventListener('visibilitychange', queue)
    window.removeEventListener('online', queue)
    window.removeEventListener('storage', refreshCloudHistorySetting)
    window.clearInterval(interval)
    window.clearTimeout(timer)
    active?.abort()
  }
}
