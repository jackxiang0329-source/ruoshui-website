import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { browserChatPath, appBasePath } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import { ACCEPT } from '../../services/attachments.js'
import { Modal } from '../base/Modal.js'
import { IconCamera16, IconPhotoLibrary16, IconTextDocument16 } from '../base/documentIcons.js'
import styles from './ChatInput.module.css'

const acceptFiles = __PRIVATE_CHAT__ ? undefined : ACCEPT

export const MobileAttachments = ({
  disabled,
  onFiles,
  onClose,
}: {
  disabled: boolean
  onFiles: (files: File[], modelReading?: boolean) => void
  onClose: () => void
}) => {
  const t = useTranslate()
  const [modelReading, setModelReading] = useState(true)
  const fileInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const fallback = useRef<HTMLDetailsElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const active = useRef(false)
  const stream = useRef<MediaStream | null>(null)
  const [camera, setCamera] = useState<'idle' | 'opening' | 'ready' | 'unavailable'>('idle')

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      stream.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const read = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(currentTarget.files ?? [])
    currentTarget.value = ''
    if (files.length) {
      onFiles(files, __PRIVATE_CHAT__ ? modelReading : undefined)
    }
  }

  const openPicker = (input: HTMLInputElement | null) => {
    if (!input) {
      return
    }
    if (fallback.current) {
      fallback.current.open = true
    }
    // Invoke the picker synchronously, while the tap still grants user activation.
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker()
      } else {
        input.click()
      }
    } catch {
      input.click()
    }
  }

  const startCamera = async () => {
    setCamera('opening')
    try {
      const current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (!active.current || !video.current) {
        current.getTracks().forEach((track) => track.stop())
        return
      }
      stream.current = current
      video.current.srcObject = current
      await video.current.play()
      if (active.current) {
        setCamera('ready')
      }
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop())
      stream.current = null
      if (active.current) {
        setCamera('unavailable')
      }
    }
  }

  const takePhoto = () => {
    const frame = video.current
    if (!frame?.videoWidth || !frame.videoHeight) {
      return
    }
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 2400 / Math.max(frame.videoWidth, frame.videoHeight))
    canvas.width = Math.round(frame.videoWidth * ratio)
    canvas.height = Math.round(frame.videoHeight * ratio)
    const context = canvas.getContext('2d')
    if (!context) {
      return
    }
    context.drawImage(frame, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (blob && active.current) {
          onFiles(
            [new File([blob], 'photo-' + Date.now() + '.jpg', { type: 'image/jpeg' })],
            __PRIVATE_CHAT__ ? modelReading : undefined
          )
        }
      },
      'image/jpeg',
      0.92
    )
  }

  const streaming = camera === 'ready' || camera === 'opening'
  return (
    <Modal title={t('uploadFile')} onClose={onClose} closable>
      {__PRIVATE_CHAT__ ? (
        <div className={styles.attachmentPolicy}>
          <label>
            <input
              type="checkbox"
              checked={modelReading}
              disabled={disabled}
              onChange={(event) => setModelReading(event.currentTarget.checked)}
            />
            {t('allowCurrentModelToRead')}
          </label>
          <p>{t(modelReading ? 'attachmentSentWhenAsked' : 'attachmentOnlyLocal')}</p>
        </div>
      ) : null}
      <section aria-label={t('uploadFile')} className={styles.nativeFileChoices}>
        <button type="button" disabled={disabled} onClick={() => openPicker(fileInput.current)}>
          <IconTextDocument16 />
          {t(__PRIVATE_CHAT__ && modelReading ? 'selectFileForModel' : 'selectAttachmentFile')}
        </button>
        <button type="button" disabled={disabled} onClick={() => openPicker(photoInput.current)}>
          <IconPhotoLibrary16 />
          {t(__PRIVATE_CHAT__ && modelReading ? 'selectPhotoForModel' : 'selectAttachmentPhoto')}
        </button>
        <button type="button" disabled={disabled || streaming} onClick={() => void startCamera()}>
          <IconCamera16 />
          {t('takeAttachmentPhoto')}
        </button>
      </section>
      <div className={styles.cameraPreview} hidden={!streaming}>
        <video ref={video} autoPlay playsInline muted />
        {camera === 'opening' ? (
          <p role="status">{t('openingAttachmentCamera')}</p>
        ) : (
          <button type="button" disabled={disabled} onClick={takePhoto}>
            {t('captureAttachmentPhoto')}
          </button>
        )}
      </div>
      {camera === 'unavailable' ? <p role="status">{t('attachmentCameraUnavailable')}</p> : null}
      <details
        className={styles.nativeFileFallback}
        ref={fallback}
        open={camera === 'unavailable' || undefined}
      >
        <summary>{t('attachmentPickerFallback')}</summary>
        <label>
          {t('selectAttachmentFile')}
          <input
            ref={fileInput}
            type="file"
            accept={acceptFiles}
            multiple
            disabled={disabled}
            onChange={read}
          />
        </label>
        <label>
          {t('selectAttachmentPhoto')}
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            multiple
            disabled={disabled}
            onChange={read}
          />
        </label>
        <label>
          {t('takeAttachmentPhoto')}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={disabled}
            onChange={read}
          />
        </label>
        {__PRIVATE_CHAT__ && appBasePath !== browserChatPath ? (
          <a href={browserChatPath} target="_blank" rel="noopener noreferrer">
            {t('openAttachmentInBrowser')}
          </a>
        ) : null}
      </details>
    </Modal>
  )
}
