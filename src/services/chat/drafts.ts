import { create } from 'zustand'
import type { TranslationMessage } from '../../i18n/index.js'
import { createId } from '../../utils/id.js'
import {
  cancelUpload,
  gatewayFileMime,
  isImage,
  resolveMimeType,
  validateFiles,
} from '../attachments.js'
import { MAX_PDF_PAGES } from '../attachmentLimits.js'
import type { FileAttachment } from './types.js'

export type DraftAttachment = {
  /** 本地标识，也是 IndexedDB 原件与上传任务的 key */
  id: string
  file: File
  isImage: boolean
  previewUrl: string | null
}

type Draft = { text: string; attachments: DraftAttachment[]; allowReading: boolean }

export const EMPTY_DRAFT: Draft = { text: '', attachments: [], allowReading: false }
let draftEpoch = 0

/** 草稿只保存在本次页面的内存中，独立于会话详情缓存；null 是新对话的草稿。 */
export const useDrafts = create<{ drafts: Map<string | null, Draft> }>(() => ({
  drafts: new Map(),
}))

export const getDraft = (sessionId: string | null): Draft =>
  useDrafts.getState().drafts.get(sessionId) ?? EMPTY_DRAFT

const updateDraft = (sessionId: string | null, update: (draft: Draft) => Draft) =>
  useDrafts.setState((state) => {
    const draft = update(state.drafts.get(sessionId) ?? EMPTY_DRAFT)
    const drafts = new Map(state.drafts)
    if (draft.text || draft.attachments.length > 0) {
      drafts.set(sessionId, draft)
    } else {
      drafts.delete(sessionId)
    }
    return { drafts }
  })

export const setDraftText = (sessionId: string | null, text: string) =>
  updateDraft(sessionId, (draft) => ({ ...draft, text }))

export const setDraftReading = (sessionId: string | null, allowReading: boolean) =>
  updateDraft(sessionId, (draft) => ({ ...draft, allowReading }))

/** Keep attachments local until the selected model receives the message. */
export const addDraftFiles = async (
  sessionId: string | null,
  files: File[],
  signal?: AbortSignal
): Promise<TranslationMessage | null> => {
  if (files.length === 0) {
    return null
  }
  const error = validateFiles(files, getDraft(sessionId).attachments.length)
  if (error) {
    return error
  }
  const epoch = draftEpoch
  const cancelled = () => signal?.aborted || epoch !== draftEpoch
  for (const file of files) {
    if (gatewayFileMime(file.name, resolveMimeType(file)) !== 'application/pdf') {
      continue
    }
    const pages = await import('./pdfAttachment.js')
      .then(({ readPdfPageCount }) => readPdfPageCount(file, signal))
      .catch(() => null)
    if (cancelled()) {
      return { key: 'attachmentCheckCanceled' }
    }
    if (pages === null) {
      return { key: 'uploadPdfPageCheckFailed', params: { name: file.name } }
    }
    if (pages > MAX_PDF_PAGES) {
      return { key: 'uploadMaxPdfPages', params: { name: file.name, pages, limit: MAX_PDF_PAGES } }
    }
  }
  if (cancelled()) {
    return { key: 'attachmentCheckCanceled' }
  }
  const countError = validateFiles(files, getDraft(sessionId).attachments.length)
  if (countError) {
    return countError
  }
  const added = files.map((file): DraftAttachment => {
    const image = isImage(resolveMimeType(file))
    return {
      id: createId(),
      file,
      isImage: image,
      previewUrl: image ? URL.createObjectURL(file) : null,
    }
  })
  updateDraft(sessionId, (draft) => ({
    ...draft,
    allowReading: false,
    attachments: [...draft.attachments, ...added],
  }))
  return null
}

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
  updateDraft(sessionId, () => EMPTY_DRAFT)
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
  useDrafts.setState({ drafts: new Map() })
}
