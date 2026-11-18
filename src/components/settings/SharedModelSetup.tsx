import { useEffect, useState } from 'react'
import { localChatPath } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import { deviceApiPresets } from '../../services/deviceApi.js'
import { readSharedDeviceApi } from '../../services/deviceApiShare.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { DeviceApiForm } from './ProviderSettings.js'

const pasteEvent = 'sqrs:paste-model-link'

export function SharedModelLinkButton({ onOpen }: { onOpen?: () => void } = {}) {
  const t = useTranslate()
  return (
    <Button
      variant="outlined"
      size="m"
      onClick={() => {
        onOpen?.()
        window.dispatchEvent(new Event(pasteEvent))
      }}
    >
      {t('sharedModelPaste')}
    </Button>
  )
}

export function SharedModelSetup() {
  const t = useTranslate()
  const [hash, setHash] = useState(() => location.hash)
  const [pasting, setPasting] = useState(false)
  const [invalidPaste, setInvalidPaste] = useState(false)
  const profile = readSharedDeviceApi(hash)

  useEffect(() => {
    const update = () => setHash(location.hash)
    const openPaste = () => {
      setInvalidPaste(false)
      setPasting(true)
    }
    window.addEventListener('hashchange', update)
    window.addEventListener(pasteEvent, openPaste)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener(pasteEvent, openPaste)
    }
  }, [])

  const close = () => {
    if (profile && location.hash === hash) {
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    setPasting(false)
    setHash('')
  }

  if (profile === null && !pasting) {
    return null
  }

  return (
    <Modal title={t('sharedModelTitle')} closable onClose={close}>
      {pasting ? (
        <form
          className="provider-settings"
          onSubmit={(event) => {
            event.preventDefault()
            const value = new FormData(event.currentTarget).get('config-link')
            try {
              const url = new URL(String(value).trim())
              const result = readSharedDeviceApi(url.hash)
              if (
                url.protocol === 'https:' &&
                url.pathname === localChatPath &&
                result &&
                result !== 'invalid'
              ) {
                setHash(url.hash)
                setPasting(false)
                return
              }
            } catch {
              // 留在输入框并显示校验提示。
            }
            setInvalidPaste(true)
          }}
        >
          <label>
            {t('sharedModelPaste')}
            <input type="url" name="config-link" autoFocus required maxLength={4096} />
          </label>
          <Button type="submit" size="m">
            {t('sharedModelRead')}
          </Button>
          {invalidPaste ? <p role="alert">{t('sharedModelInvalid')}</p> : null}
        </form>
      ) : profile === 'invalid' ? (
        <p role="alert">{t('sharedModelInvalid')}</p>
      ) : profile ? (
        <div className="provider-settings">
          <p>
            {t('sharedModelDestination', {
              service:
                profile.provider === 'custom'
                  ? new URL(profile.endpoint).host
                  : deviceApiPresets[profile.provider].label,
            })}
          </p>
          <DeviceApiForm
            key={hash}
            initialProvider={profile.provider}
            sharedProfile={profile}
            onConnected={close}
          />
        </div>
      ) : null}
    </Modal>
  )
}
