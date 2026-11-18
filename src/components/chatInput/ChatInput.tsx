import clsx from 'clsx'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import {
  IconGlobeLanguageOutline14,
  IconEllipsisOutline16,
  IconDownloadOutline16,
  IconPaperclipOutline16,
  IconSendOutline16,
  IconStopFill16,
  IconThinkOutline14,
} from '../base/icons.js'
import { setSearch, setThinking, useSettings } from '../../services/settings.js'
import { isAndroidShell } from '../../app/install.js'
import { useIsMobile, usePrimaryTouch } from '../../app/viewport.js'
import { sendMessage, stopReply, useChatStore } from '../../services/chat/store.js'
import {
  addDraftFilesBatch,
  type RejectedAttachment,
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
import { Tooltip } from '../base/Tooltip.js'
import { compatibleEndpoint, deviceApiPresets } from '../../services/deviceApi.js'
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
import { Modal } from '../base/Modal.js'
import { Button } from '../base/Button.js'
import { AttachmentPreview } from './AttachmentPreview.js'
import { DraftAttachments } from './DraftAttachments.js'
import { MobileAttachments } from './MobileAttachments.js'
import { useVoiceInput } from './useVoiceInput.js'
import { VoiceButton } from './VoiceButton.js'
import { Spectrum } from './Spectrum.js'
import { useTranslate } from '../../i18n/index.js'
import styles from './ChatInput.module.css'

/** 输入框：自适应高度的文本框 + 文件 + 深度思考与智能搜索开关 + 语音输入 + 发送 / 停止 */
export const ChatInput = memo(function ChatInput({ sessionId }: { sessionId: string | null }) {
  // 切换目标时释放录音、转写和 DOM 状态；文字与附件由草稿服务保留。
  return <Input key={sessionId === null ? 'new' : `session:${sessionId}`} sessionId={sessionId} />
})

const quickPrompts = [
  ['promptStrictProof', 'promptStrictProofText'],
  ['promptCheckConditions', 'promptCheckConditionsText'],
  ['promptHint', 'promptHintText'],
  ['promptReview', 'promptReviewText'],
] as const

const Input = ({ sessionId }: { sessionId: string | null }) => {
  const t = useTranslate()
  const android = __PRIVATE_CHAT__ && isAndroidShell()
  const draft = useDrafts((state) => state.drafts.get(sessionId) ?? EMPTY_DRAFT)
  const draftSaveFailed = useDrafts((state) => state.saveFailed)
  const { text, attachments } = draft
  const setText = (value: string) => setDraftText(sessionId, value)
  const draftReady = text.trim().length > 0 || attachments.length > 0
  const routes = useProviders((state) => state.routes)
  const routeId = useProviders((state) => state.routeId)
  const route = routes.find((item) => item.id === routeId)
  const profiles = useProviders((state) => state.deviceProfiles)
  const profile = profiles.find(({ id }) => id === routeId)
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
  const composerOptionsRef = useRef<HTMLButtonElement>(null)
  const [attachmentMenu, setAttachmentMenu] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [composerOptions, setComposerOptions] = useState(false)
  const pendingCheck = useRef<AbortController | null>(null)
  const [checkingFiles, setCheckingFiles] = useState(false)
  const [rejectedFiles, setRejectedFiles] = useState<RejectedAttachment[]>([])
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  useEffect(() => () => pendingCheck.current?.abort(), [])
  useEffect(() => {
    if (importingHistory) {
      pendingCheck.current?.abort()
    }
  }, [importingHistory])
  const acceptFiles = async (files: File[]) => {
    if (!files.length || pendingCheck.current || useChatStore.getState().importingHistory) {
      return 0
    }
    const controller = new AbortController()
    pendingCheck.current = controller
    setCheckingFiles(true)
    setRejectedFiles([])
    try {
      const result = await addDraftFilesBatch(sessionId, files, controller.signal)
      if (controller.signal.aborted) {
        return 0
      }
      setRejectedFiles(result.rejected)
      return result.added
    } finally {
      pendingCheck.current = null
      setCheckingFiles(false)
    }
  }
  const addPickedFiles = (files: File[], modelReading?: boolean) => {
    setAttachmentMenu(false)
    void acceptFiles(files).then((added) => {
      if (added) {
        if (modelReading !== undefined) {
          setDraftReading(sessionId, modelReading)
        }
        showToast({
          key: modelReading ? 'attachmentsReadyForModel' : 'attachmentsAdded',
          params: { count: added },
        })
      }
    })
  }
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
  const incompatible =
    __PRIVATE_CHAT__ && route ? attachments.filter(({ file }) => !readableBy(file, route)) : []
  const readsFiles = __PRIVATE_CHAT__ && !!route && attachments.length > 0 && !incompatible.length
  const blockedAttachments =
    __PRIVATE_CHAT__ && draft.allowReading && !!route && incompatible.length > 0
  const localSave =
    __PRIVATE_CHAT__ && !text.trim() && attachments.length > 0 && !draft.allowReading
  const fileControls = (
    <>
      <DraftAttachments items={attachments} onRemove={removeFile} />
      {rejectedFiles.length ? (
        <div className={styles.attachmentNotice} role="alert">
          <ul>
            {rejectedFiles.map(({ name, error }, index) => (
              <li key={index}>
                {name} · {t(error.key, error.params)}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setRejectedFiles([])}>
            {t('close')}
          </button>
        </div>
      ) : null}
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
              checked={draft.allowReading}
              onChange={(event) => setDraftReading(sessionId, event.currentTarget.checked)}
            />
            {t('allowCurrentModelToRead')}
          </label>
          <Button
            size="s"
            variant="outlined"
            disabled={importingHistory || checkingFiles}
            onClick={() => setPreviewOpen(true)}
          >
            {t('attachmentPreviewTitle')}
          </Button>
          {previewOpen && !importingHistory ? (
            <AttachmentPreview
              key={routeId ?? ''}
              sessionId={sessionId}
              route={routeId ?? ''}
              allowReading={draft.allowReading}
              onClose={() => setPreviewOpen(false)}
            />
          ) : null}
          {blockedAttachments ? (
            <p className={styles.attachmentNotice} role="alert">
              {t('selectedModelCannotRead', {
                names: incompatible.map(({ file }) => file.name).join('、'),
              })}
            </p>
          ) : (
            <p className={styles.attachmentNotice} role="status">
              {t(draft.allowReading ? 'attachmentSentWhenAsked' : 'attachmentOnlyLocal')}
            </p>
          )}
        </div>
      ) : null}
      {!android && attachments.length ? (
        <p className={styles.attachmentNotice}>
          {t('dragFileDesc', attachmentLimits)} {t('attachmentReadNotice')}
        </p>
      ) : null}
    </>
  )
  const canSend =
    (online || localSave) &&
    !importingHistory &&
    !checkingFiles &&
    !blockedAttachments &&
    !streaming &&
    voice.status === 'idle' &&
    draftReady

  const send = () => {
    if (
      blockedAttachments ||
      (!navigator.onLine && !localSave) ||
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

  const requestInfo =
    __PRIVATE_CHAT__ && route && draftReady
      ? localSave
        ? t('requestOnDevice')
        : t('requestDestination', {
            provider:
              profile?.provider === 'custom'
                ? new URL(compatibleEndpoint(profile.endpoint ?? '', profile.mode) ?? location.href)
                    .hostname
                : profile
                  ? deviceApiPresets[profile.provider].label
                  : route.label,
            model: route.model,
            channel: t(
              profile?.provider === 'custom' && !profile.viaSite
                ? 'requestDirect'
                : 'requestGateway'
            ),
            count: draft.allowReading && readsFiles ? attachments.length : 0,
          })
      : null
  const promptButtons =
    __PRIVATE_CHAT__ && sessionId !== null ? (
      <div>
        {quickPrompts.map(([label, prompt]) => (
          <button
            type="button"
            key={label}
            disabled={importingHistory}
            onClick={(event) => {
              setText([getDraft(sessionId).text.trimEnd(), t(prompt)].filter(Boolean).join('\n\n'))
              setComposerOptions(false)
              event.currentTarget.closest('details')?.removeAttribute('open')
              textareaRef.current?.focus()
            }}
          >
            {t(label)}
          </button>
        ))}
      </div>
    ) : null

  return (
    <div
      className={clsx(styles.wrapper, sessionId === null ? styles.home : styles.session)}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          textareaRef.current?.focus({ preventScroll: true })
        }
      }}
    >
      {mobileKeyboard && attachmentMenu ? (
        <MobileAttachments
          disabled={importingHistory || checkingFiles}
          onFiles={addPickedFiles}
          onClose={() => setAttachmentMenu(false)}
        />
      ) : null}
      {draftSaveFailed ? (
        <p className={styles.attachmentNotice} role="alert">
          {t('draftSaveFailed')}
        </p>
      ) : null}
      {!online ? (
        <p className={styles.attachmentNotice} role="status">
          {t('offlineDraftNotice')}
        </p>
      ) : null}
      {requestInfo && !android ? <p className={styles.requestDetails}>{requestInfo}</p> : null}
      {promptButtons && !android ? (
        <details className={styles.quickPrompts}>
          <summary>{t('mathQuickPrompts')}</summary>
          {promptButtons}
        </details>
      ) : null}
      {android && composerOptions ? (
        <Modal
          title={t('androidComposerOptions')}
          closable
          onClose={() => {
            setComposerOptions(false)
            composerOptionsRef.current?.focus()
          }}
        >
          <div className={styles.composerDetails}>
            {requestInfo ? <p className={styles.requestDetails}>{requestInfo}</p> : null}
            {promptButtons ? (
              <section className={styles.quickPrompts} aria-label={t('mathQuickPrompts')}>
                <strong>{t('mathQuickPrompts')}</strong>
                {promptButtons}
              </section>
            ) : null}
            {attachments.length ? (
              <p>
                {t('dragFileDesc', attachmentLimits)} {t('attachmentReadNotice')}
              </p>
            ) : null}
            <p>{t('contentCaveat')}</p>
          </div>
        </Modal>
      ) : null}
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
          {!android || !routeId || route?.thinking ? (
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
          ) : null}
          {!android || !routeId || route?.search ? (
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
          ) : null}
          {android && (requestInfo || promptButtons) ? (
            <button
              type="button"
              ref={composerOptionsRef}
              className={styles.moreButton}
              aria-label={t('androidComposerOptions')}
              aria-haspopup="dialog"
              aria-expanded={composerOptions}
              onClick={() => {
                textareaRef.current?.blur()
                setComposerOptions(true)
              }}
            >
              <IconEllipsisOutline16 />
            </button>
          ) : null}
        </div>
        <div className={styles.right}>
          {!android || (voice.available && deepseekKey) || voice.status !== 'idle' ? (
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
          ) : null}
          {mobileKeyboard ? (
            <button
              type="button"
              data-file-picker=""
              className={clsx(styles.filePicker, styles.fileTrigger)}
              aria-label={t('uploadFile')}
              aria-expanded={attachmentMenu}
              aria-haspopup="dialog"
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
      {isMobile ? fileControls : null}
      {dragging ? <DragMask /> : null}
    </div>
  )
}
