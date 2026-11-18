import { create } from 'zustand'
import type { TranslationMessage } from '../../i18n/index.js'
import { createId } from '../../utils/id.js'
import {
  cancelUpload,
  gatewayFileMime,
  isImage,
  inspectSelectedFile,
  resolveMimeType,
  validateFiles,
} from '../attachments.js'
import { MAX_PDF_PAGES } from '../attachmentLimits.js'
import { loadDrafts, reportStorageError, writeDraft, type StoredDraft } from './db.js'
import type { FileAttachment } from './types.js'

export type DraftAttachment = {
  /** 本地标识，也是 IndexedDB 原件与上传任务的 key */
  id: string
  file: File
  isImage: boolean
  previewUrl: string | null
}

type Draft = {
  text: string
  attachments: DraftAttachment[]
  allowReading: boolean
  revision?: string
}

export const EMPTY_DRAFT: Draft = { text: '', attachments: [], allowReading: false }
let draftEpoch = 0

/** 草稿独立保存于本机数据库，null 是新对话。 */
export const useDrafts = create<{ drafts: Map<string | null, Draft>; saveFailed: boolean }>(() => ({
  drafts: new Map(),
  saveFailed: false,
}))

export const getDraft = (sessionId: string | null): Draft =>
  useDrafts.getState().drafts.get(sessionId) ?? EMPTY_DRAFT

const newDraftId = 'new'
const recordId = (sessionId: string | null) =>
  sessionId === null ? newDraftId : 'session:' + sessionId
const bufferedDrafts = new Map<string, StoredDraft | undefined>()
let timer: ReturnType<typeof setTimeout> | undefined

export const flushDrafts = () => {
  clearTimeout(timer)
  timer = undefined
  for (const [id, draft] of bufferedDrafts) {
    void writeDraft(id, draft).catch((error: unknown) => {
      useDrafts.setState({ saveFailed: true })
      reportStorageError('save draft')(error)
    })
  }
  bufferedDrafts.clear()
}

function attachment(id: string, file: File): DraftAttachment {
  const image = isImage(resolveMimeType(file))
  return { id, file, isImage: image, previewUrl: image ? URL.createObjectURL(file) : null }
}

export const restoreDrafts = async (sessionIds: Set<string>, isCurrent: () => boolean) => {
  const rows = await loadDrafts()
  if (!isCurrent()) {
    return
  }
  const drafts = new Map<string | null, Draft>()
  for (const row of rows) {
    const id = row.id === newDraftId ? null : row.id.slice('session:'.length)
    if (id !== null && !sessionIds.has(id)) {
      continue
    }
    drafts.set(id, {
      revision: row.revision,
      text: row.text,
      allowReading: row.allowReading,
      attachments: row.attachments.map(({ id, file }) => attachment(id, file)),
    })
  }
  useDrafts.setState({ drafts })
}

export const submittedDraft = (sessionId: string | null) => {
  flushDrafts()
  const revision = getDraft(sessionId).revision
  return revision ? { id: recordId(sessionId), revision } : undefined
}

const updateDraft = (
  sessionId: string | null,
  update: (draft: Draft) => Draft,
  storage: 'soon' | 'now' | 'none' = 'now'
) =>
  useDrafts.setState((state) => {
    const draft = { ...update(state.drafts.get(sessionId) ?? EMPTY_DRAFT), revision: createId() }
    const drafts = new Map(state.drafts)
    if (draft.text || draft.attachments.length > 0) {
      drafts.set(sessionId, draft)
    } else {
      drafts.delete(sessionId)
    }
    if (storage !== 'none') {
      const id = recordId(sessionId)
      bufferedDrafts.set(
        id,
        drafts.has(sessionId)
          ? {
              id,
              revision: draft.revision,
              text: draft.text,
              allowReading: draft.allowReading,
              attachments: draft.attachments.map(({ id, file }) => ({ id, file })),
            }
          : undefined
      )
      if (storage === 'now') {
        flushDrafts()
      } else {
        clearTimeout(timer)
        timer = setTimeout(flushDrafts, 220)
      }
    }
    return { drafts }
  })

export const setDraftText = (sessionId: string | null, text: string) =>
  updateDraft(sessionId, (draft) => ({ ...draft, text }), 'soon')

export const setDraftReading = (sessionId: string | null, allowReading: boolean) =>
  updateDraft(sessionId, (draft) => ({ ...draft, allowReading }))

export type RejectedAttachment = { name: string; error: TranslationMessage }

/** Validate each file in a selection; compatible originals remain on this device until sent. */
export const addDraftFilesBatch = async (
  sessionId: string | null,
  files: File[],
  signal?: AbortSignal
) => {
  const rejected: RejectedAttachment[] = []
  const accepted: File[] = []
  const epoch = draftEpoch
  const cancelled = () => signal?.aborted || epoch !== draftEpoch
  const currentCount = getDraft(sessionId).attachments.length
  for (let file of files) {
    if (cancelled()) {
      return { added: 0, rejected: [] }
    }
    let error = validateFiles([file], currentCount + accepted.length)
    if (!error && __PRIVATE_CHAT__) {
      try {
        file = await inspectSelectedFile(file)
      } catch {
        error = { key: 'attachmentBytesUnavailable' }
      }
    }
    if (!error && gatewayFileMime(file.name, resolveMimeType(file)) === 'application/pdf') {
      const pages = await import('./pdfAttachment.js')
        .then(({ readPdfPageCount }) => readPdfPageCount(file, signal))
        .catch(() => null)
      if (pages === null) {
        error = { key: 'uploadPdfPageCheckFailed', params: { name: file.name } }
      } else if (pages > MAX_PDF_PAGES) {
        error = {
          key: 'uploadMaxPdfPages',
          params: { name: file.name, pages, limit: MAX_PDF_PAGES },
        }
      }
    }
    if (error) {
      rejected.push({ name: file.name, error })
    } else {
      accepted.push(file)
    }
  }
  if (cancelled()) {
    return { added: 0, rejected: [] }
  }
  const attachments: DraftAttachment[] = []
  for (const file of accepted) {
    const error = validateFiles([file], getDraft(sessionId).attachments.length + attachments.length)
    if (error) {
      rejected.push({ name: file.name, error })
    } else {
      attachments.push(attachment(createId(), file))
    }
  }
  if (attachments.length) {
    updateDraft(sessionId, (draft) => ({
      ...draft,
      allowReading: false,
      attachments: [...draft.attachments, ...attachments],
    }))
  }
  return { added: attachments.length, rejected }
}

export const addDraftFiles = async (
  sessionId: string | null,
  files: File[],
  signal?: AbortSignal
) => (await addDraftFilesBatch(sessionId, files, signal)).rejected[0]?.error ?? null

/** Snapshot draft text and local files for the selected model. */
export const prepareDraftMessage = (draft: Draft) => {
  const text = draft.text.trim()
  if (!text && draft.attachments.length === 0) {
    return null
  }
  const files: (FileAttachment & { blob: Blob })[] = draft.attachments.map((attachment) => ({
    id: attachment.id,
    serverId: null,
    name: attachment.file.name,
    size: attachment.file.size,
    isImage: attachment.isImage,
    mimeType: resolveMimeType(attachment.file),
    blob: attachment.file,
  }))
  return { text, files }
}

const releaseAttachment = (attachment: DraftAttachment, cancel: boolean) => {
  if (cancel) {
    cancelUpload(attachment.id)
  }
  if (attachment.previewUrl) {
    URL.revokeObjectURL(attachment.previewUrl)
  }
}

export const removeDraftAttachment = (sessionId: string | null, attachmentId: string) => {
  const attachment = getDraft(sessionId).attachments.find((item) => item.id === attachmentId)
  if (!attachment) {
    return
  }
  releaseAttachment(attachment, true)
  updateDraft(sessionId, (draft) => ({
    ...draft,
    attachments: draft.attachments.filter((item) => item.id !== attachmentId),
  }))
}

/** 发送成功后原件与 serverId 已交给会话，释放预览但保留上传完成态。 */
export const clearSentDraft = (sessionId: string | null) => {
  getDraft(sessionId).attachments.forEach((attachment) => releaseAttachment(attachment, false))
  updateDraft(sessionId, () => EMPTY_DRAFT, 'none')
}

/** 删除会话或替换历史成功后，释放尚未发送的草稿及上传任务。 */
export const clearDraft = (sessionId: string | null) => {
  draftEpoch++
  getDraft(sessionId).attachments.forEach((attachment) => releaseAttachment(attachment, true))
  updateDraft(sessionId, () => EMPTY_DRAFT)
}

export const clearAllDrafts = () => {
  draftEpoch++
  for (const draft of useDrafts.getState().drafts.values()) {
    draft.attachments.forEach((attachment) => releaseAttachment(attachment, true))
  }
  bufferedDrafts.clear()
  flushDrafts()
  useDrafts.setState({ drafts: new Map(), saveFailed: false })
}
