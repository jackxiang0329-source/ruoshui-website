import { useRef, useState } from 'react'
import { isLocalChat } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import { deviceApiPresets, type DeviceProvider } from '../../services/deviceApi.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { SharedModelLinkButton } from '../settings/SharedModelSetup.js'
import { DeviceApiForm } from '../settings/ProviderSettings.js'
import styles from './Welcome.module.css'

const providers = [
  ['deepseek', 'https://platform.deepseek.com/api_keys'],
  ['openai', 'https://platform.openai.com/api-keys'],
  ['gemini', 'https://aistudio.google.com/apikey'],
  ['opencode-console', 'https://opencode.ai/docs/console/models/'],
] as const

export function WelcomeApiSetup() {
  const t = useTranslate()
  const [provider, setProvider] = useState<DeviceProvider | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const help = providers.find(([id]) => id === provider)?.[1]
  const close = () => {
    setProvider(null)
    trigger.current?.focus()
  }

  return (
    <section className={styles.apiSetup} aria-label={t('welcomeSetupHeading')}>
      <h2>{t('welcomeSetupHeading')}</h2>
      <p>{t('welcomeSetupPrompt')}</p>
      <div className={styles.apiSetupOptions}>
        {providers.map(([id]) => (
          <Button
            key={id}
            type="button"
            size="m"
            variant="outlined"
            onClick={(event) => {
              trigger.current = event.currentTarget
              setProvider(id)
            }}
          >
            {deviceApiPresets[id].label}
          </Button>
        ))}
        <Button
          type="button"
          size="m"
          variant="outlined"
          onClick={(event) => {
            trigger.current = event.currentTarget
            setProvider('custom')
          }}
        >
          {t('welcomeSetupOther')}
        </Button>
        <SharedModelLinkButton />
      </div>
      <details className={styles.apiSetupHelp}>
        <summary>{t('welcomeSetupNoKey')}</summary>
        <p>{t('welcomeSetupHowToGetKey')}</p>
        <div className={styles.apiSetupLinks}>
          {providers.map(([id, url]) => (
            <a key={id} href={url} target="_blank" rel="noreferrer">
              {deviceApiPresets[id].label}
            </a>
          ))}
          {isLocalChat ? <a href="/chat/login">{t('localModeTokenLogin')}</a> : null}
        </div>
      </details>
      {provider ? (
        <Modal
          title={t('welcomeSetupConnect', {
            provider:
              provider === 'custom' ? t('welcomeSetupOther') : deviceApiPresets[provider].label,
          })}
          closable
          onClose={close}
          className={styles.setupDialog}
        >
          <div className="provider-settings">
            <p>{t('welcomeSetupKeyHint')}</p>
            {help ? (
              <p>
                <a href={help} target="_blank" rel="noreferrer">
                  {t('welcomeSetupGetKey')}
                </a>
              </p>
            ) : null}
            <DeviceApiForm
              key={provider}
              initialProvider={provider}
              onConnected={() => setProvider(null)}
            />
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
