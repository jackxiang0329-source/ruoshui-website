import clsx from 'clsx'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  IconGlobeLanguageOutline14,
  IconDownloadOutline16,
  IconPaperclipOutline16,
  IconSendOutline16,
  IconStopFill16,
  IconThinkOutline14,
} from '../base/icons.js'
import { setSearch, setThinking, useSettings } from '../../services/settings.js'
import { useIsMobile, usePrimaryTouch } from '../../app/viewport.js'
import { sendMessage, stopReply, useChatStore } from '../../services/chat/store.js'
import {
  addDraftFiles,
  EMPTY_DRAFT,
  getDraft,
  prepareDraftMessage,
  removeDraftAttachment,
  setDraftText,
  setDraftReading,
  useDrafts,
} from '../../services/chat/drafts.js'
import { stopReadAloud } from '../../services/speech/readAloud.js'
import { FilePicker } from '../base/FilePicker.js'
import { IconCamera16, IconPhotoLibrary16, IconTextDocument16 } from '../base/documentIcons.js'
import { appBasePath, browserChatPath } from '../../app/basePath.js'
import { Tooltip } from '../base/Tooltip.js'
import { useProviders } from '../../services/providers.js'
import { ensureApiKey } from '../settings/settingsDialogState.js'
import { DragMask, useFileDrop } from './DragMask.js'
import { showToast } from '../base/toastState.js'
import { attachmentLimits } from '../../services/attachmentLimits.js'
import {
  ACCEPT,
  canReadGatewayFile,
  gatewayFileMime,
  resolveMimeType,
} from '../../services/attachments.js'
import { DraftAttachments } from './DraftAttachments.js'
import { RhmathPublicationButton } from '../messages/RhmathPublicationButton.js'
import { useVoiceInput } from './useVoiceInput.js'
import { VoiceButton } from './VoiceButton.js'
import { Spectrum } from './Spectrum.js'
import { useTranslate } from '../../i18n/index.js'
import styles from './ChatInput.module.css'

const attachmentSources = [
  {
    key: 'selectAttachmentFile',
    Icon: IconTextDocument16,
    accept: __PRIVATE_CHAT__ ? undefined : ACCEPT,
    capture: undefined,
  },
  { key: 'selectAttachmentPhoto', Icon: IconPhotoLibrary16, accept: 'image/*', capture: undefined },
  { key: 'takeAttachmentPhoto', Icon: IconCamera16, accept: 'image/*', capture: 'environment' },
] as const

/** 输入框：自适应高度的文本框 + 文件 + 深度思考与智能搜索开关 + 语音输入 + 发送 / 停止 */
export const ChatInput = memo(function ChatInput({ sessionId }: { sessionId: string | null }) {
  // 切换目标时释放录音、转写和 DOM 状态；文字与附件由草稿服务保留。
  return <Input key={sessionId === null ? 'new' : `session:${sessionId}`} sessionId={sessionId} />
})

const Input = ({ sessionId }: { sessionId: string | null }) => {
  const t = useTranslate()
  const draft = useDrafts((state) => state.drafts.get(sessionId) ?? EMPTY_DRAFT)
  const { text, attachments } = draft
  const publicationFiles = useMemo(() => attachments.map(({ file }) => file), [attachments])
  const setText = (value: string) => setDraftText(sessionId, value)
  const draftReady = text.trim().length > 0 || attachments.length > 0
  const routes = useProviders((state) => state.routes)
  const routeId = useProviders((state) => state.routeId)
  const route = routes.find((item) => item.id === routeId)
  const deepseekKey = useSettings((state) => state.apiKey)
  const streaming = useChatStore(
    (state) => sessionId !== null && Object.hasOwn(state.streaming, sessionId)
  )
  const thinking = useSettings((state) => state.thinking)
  const importingHistory = useChatStore((state) => state.importingHistory)
  const isMobile = useIsMobile()
  const mobileKeyboard = usePrimaryTouch() && isMobile
  const search = useSettings((state) => state.search)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const attachmentMenuId = useId()
  const [attachmentMenu, setAttachmentMenu] = useState(false)
  const pendingCheck = useRef<AbortController | null>(null)
  const [checkingFiles, setCheckingFiles] = useState(false)
  useEffect(() => () => pendingCheck.current?.abort(), [])
  useEffect(() => {
    if (importingHistory) {
      pendingCheck.current?.abort()
    }
  }, [importingHistory])
  const acceptFiles = async (files: File[]) => {
    if (!files.length || pendingCheck.current || useChatStore.getState().importingHistory) {
      return false
    }
    const controller = new AbortController()
    pendingCheck.current = controller
    setCheckingFiles(true)
    try {
      const error = await addDraftFiles(sessionId, files, controller.signal)
      if (!controller.signal.aborted && error) {
        showToast({ ...error, type: 'error' })
      }
      return !error && !controller.signal.aborted
    } finally {
      pendingCheck.current = null
      setCheckingFiles(false)
    }
  }
  const addPickedFiles = (files: File[]) => {
    void acceptFiles(files).then((accepted) => {
      if (accepted) {
        setAttachmentMenu(false)
        showToast({ key: 'attachmentsAdded', params: { count: files.length } })
      }
    })
  }
  const attachmentPanel =
    mobileKeyboard && attachmentMenu ? (
      <section
        id={attachmentMenuId}
        className={styles.nativeFileChoices}
        aria-label={t('uploadFile')}
        data-file-picker=""
      >
        {attachmentSources.map(({ key, Icon, accept, capture }) => (
          <FilePicker
            key={key}
            label={t(key)}
            className={styles.attachmentSource}
            accept={accept}
            capture={capture}
            multiple={!capture}
            disabled={importingHistory || checkingFiles}
            onFiles={addPickedFiles}
          >
            <Icon />
            <span>{t(key)}</span>
          </FilePicker>
        ))}
        <p className={styles.attachmentLimits}>{t('dragFileDesc', attachmentLimits)}</p>
        {__PRIVATE_CHAT__ && appBasePath !== browserChatPath ? (
          <a href={browserChatPath} target="_blank" rel="noopener noreferrer">
            {t('openAttachmentInBrowser')}
          </a>
        ) : null}
      </section>
    ) : null
  const removeFile = useCallback(
    (id: string) => {
      if (!useChatStore.getState().importingHistory) {
        removeDraftAttachment(sessionId, id)
      }
    },
    [sessionId]
  )
  const dragging = useFileDrop((files) => void acceptFiles(files))

  /** 转写结果插入到光标处，并把光标移到插入内容之后 */
  const voice = useVoiceInput((transcript) => {
    const textarea = textareaRef.current
    const current = getDraft(sessionId).text
    const start = textarea?.selectionStart ?? current.length
    const end = textarea?.selectionEnd ?? current.length
    setText(current.slice(0, start) + transcript + current.slice(end))
    requestAnimationFrame(() => {
      textarea?.focus({ preventScroll: true })
      textarea?.setSelectionRange(start + transcript.length, start + transcript.length)
    })
  })

  // 欢迎页导入后会话 ID 不变，不能依赖卸载取消语音；订阅开始事件也覆盖快速完成的导入。
  const cancelVoice = voice.cancel
  useEffect(
    () =>
      useChatStore.subscribe((state, previous) => {
        if (state.importingHistory && !previous.importingHistory) {
          cancelVoice()
        }
      }),
    [cancelVoice]
  )

  // 移动端录音时用频谱替代输入框内容
  const recording = voice.status === 'recording'

  const readableBy = (file: File, model: typeof route) =>
    canReadGatewayFile(file.name, gatewayFileMime(file.name, resolveMimeType(file)), model)
  const readsFiles =
    __PRIVATE_CHAT__ && !!route && attachments.some(({ file }) => readableBy(file, route))
  const localSave =
    __PRIVATE_CHAT__ &&
    !text.trim() &&
    attachments.length > 0 &&
    !(draft.allowReading && readsFiles)
  const fileControls = (
    <>
      <DraftAttachments items={attachments} onRemove={removeFile} />
      {checkingFiles ? (
        <p className={styles.attachmentNotice} role="status">
          {t('attachmentChecking')}
        </p>
      ) : null}
      {__PRIVATE_CHAT__ && attachments.length ? (
        <div className={styles.attachmentPolicy}>
          <label>
            <input
              type="checkbox"
              checked={draft.allowReading && readsFiles}
              disabled={!readsFiles}
              onChange={(event) => setDraftReading(sessionId, event.currentTarget.checked)}
            />
            {t('allowCurrentModelToRead')}
          </label>
          <details>
            <summary>{t('attachmentCompatibility')}</summary>
            <ul>
              {attachments.map(({ id, file }) => {
                const compatible = routes.filter((model) => readableBy(file, model))
                const unavailable = routes.filter((model) => !readableBy(file, model))
                return (
                  <li key={id}>
                    <strong>{file.name}</strong>
                    <div>
                      {t('attachmentCanRead', {
                        models:
                          compatible.map(({ label }) => label).join('、') || t('noAttachmentModel'),
                      })}
                    </div>
                    {unavailable.length ? (
                      <div>
                        {t('attachmentCannotRead', {
                          models: unavailable.map(({ label }) => label).join('、'),
                        })}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </details>
        </div>
      ) : null}
      {attachments.length ? (
        <p className={styles.attachmentNotice}>
          {t('dragFileDesc', attachmentLimits)} {t('attachmentReadNotice')}
        </p>
      ) : null}
    </>
  )
  const canSend =
    !importingHistory && !checkingFiles && !streaming && voice.status === 'idle' && draftReady

  const send = () => {
    if (
      useChatStore.getState().importingHistory ||
      pendingCheck.current ||
      voice.status !== 'idle' ||
      !prepareDraftMessage(getDraft(sessionId))
    ) {
      return
    }
    // 文本与上传完成态由提交动作读取最新快照，不使用上一次渲染的草稿。
    if ((!localSave && !ensureApiKey()) || !sendMessage(sessionId)) {
      return
    }
    stopReadAloud()
    if (mobileKeyboard) {
      textareaRef.current?.blur()
    } else {
      textareaRef.current?.focus()
    }
  }

  return (
    <div
      className={clsx(styles.wrapper, sessionId === null ? styles.home : styles.session)}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          textareaRef.current?.focus({ preventScroll: true })
        }
      }}
    >
      {attachmentPanel}
      {isMobile ? null : fileControls}
      <div className={styles.textareaWrapper}>
        <textarea
          ref={textareaRef}
          data-chat-editor=""
          className={clsx(styles.textarea, recording && isMobile && styles.textareaHidden)}
          placeholder={t('chatInputPlaceholderChat')}
          rows={isMobile ? 1 : 2}
          // 移动端不自动聚焦，避免一打开就弹出键盘
          autoFocus={!mobileKeyboard}
          disabled={importingHistory}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send()
            }
          }}
          onPaste={(event) => {
            const files = Array.from(event.clipboardData.files)
            if (files.length > 0) {
              event.preventDefault()
              void acceptFiles(files)
            }
          }}
        />
        {recording && isMobile ? <Spectrum getAnalyser={voice.getAnalyser} /> : null}
        <div className={styles.mirror} aria-hidden>
          {`${text}\n`}
        </div>
      </div>
      <div className={styles.functionRow}>
        {/* 深度思考 / 智能搜索开关，tooltip 在按钮上方 */}
        <div className={styles.toggles}>
          <Tooltip content={t('deactivatedThinkTooltip')}>
            <button
              type="button"
              className={clsx(
                styles.toggle,
                thinking && (!routeId || route?.thinking) && styles.selected
              )}
              aria-label={t('thinkingSwitch')}
              aria-pressed={thinking && (!routeId || !!route?.thinking)}
              disabled={!!routeId && !route?.thinking}
              onClick={() => setThinking(!thinking)}
            >
              <IconThinkOutline14 />
              <span className={styles.toggleLabel}>{t('thinkingSwitch')}</span>
            </button>
          </Tooltip>
          <Tooltip content={t('deactivatedSearchTooltip')}>
            <button
              type="button"
              className={clsx(
                styles.toggle,
                search && (!routeId || route?.search) && styles.selected
              )}
              aria-label={t('search')}
              aria-pressed={search && (!routeId || !!route?.search)}
              disabled={!!routeId && !route?.search}
              onClick={() => setSearch(!search)}
            >
              <IconGlobeLanguageOutline14 />
              <span className={styles.toggleLabel}>{t('search')}</span>
            </button>
          </Tooltip>
        </div>
        <div className={styles.right}>
          <VoiceButton
            status={voice.status}
            disabled={!voice.available || !deepseekKey}
            requiresDeepSeekKey={voice.available && !deepseekKey}
            seconds={voice.seconds}
            onClick={() => {
              if (
                voice.status !== 'idle' ||
                (!useChatStore.getState().importingHistory && !!deepseekKey)
              ) {
                void voice.toggle()
              }
            }}
          />
          {mobileKeyboard ? (
            <button
              type="button"
              data-file-picker=""
              className={clsx(styles.filePicker, styles.fileTrigger)}
              aria-label={t('uploadFile')}
              aria-expanded={attachmentMenu}
              aria-controls={attachmentMenu ? attachmentMenuId : undefined}
              disabled={importingHistory || checkingFiles}
              onClick={() => {
                textareaRef.current?.blur()
                setAttachmentMenu((open) => !open)
              }}
            >
              <IconPaperclipOutline16 />
            </button>
          ) : (
            <FilePicker
              label={t('uploadFile')}
              className={styles.filePicker}
              disabled={importingHistory || checkingFiles}
              multiple
              accept={__PRIVATE_CHAT__ ? undefined : ACCEPT}
              onFiles={addPickedFiles}
            >
              <IconPaperclipOutline16 />
            </FilePicker>
          )}
          {streaming && sessionId ? (
            <button
              type="button"
              className={styles.sendButton}
              aria-label={t('chatInputStopButtonTooltip')}
              onClick={() => {
                stopReadAloud()
                stopReply(sessionId)
              }}
            >
              <IconStopFill16 />
            </button>
          ) : (
            <button
              type="button"
              className={clsx(styles.sendButton, !canSend && styles.disabled)}
              aria-label={t(localSave ? 'saveAttachmentsLocally' : 'send')}
              title={localSave ? t('saveAttachmentsLocally') : undefined}
              aria-disabled={!canSend}
              onClick={send}
            >
              {localSave ? <IconDownloadOutline16 /> : <IconSendOutline16 />}
            </button>
          )}
        </div>
      </div>
      {__PRIVATE_CHAT__ && canSend && draftReady ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '0 8px 8px' }}>
          <RhmathPublicationButton text={text} intent="task" files={publicationFiles} />
        </div>
      ) : null}
      {isMobile ? fileControls : null}
      {dragging ? <DragMask /> : null}
    </div>
  )
}
