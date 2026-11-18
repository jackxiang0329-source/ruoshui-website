import { useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import {
  deviceApiPresets,
  officialDeviceProviders,
  relayDeviceProviders,
  type DeviceProvider,
} from '../../services/deviceApi.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { DeviceApiForm } from './DeviceApiForm.js'
import { SharedModelLinkButton } from './SharedModelSetup.js'
import styles from './ModelSetup.module.css'

type Group = 'official' | 'relay'
export type ModelSetupStep =
  | { group: Group; provider?: DeviceProvider }
  | { provider: 'deepseek'; group?: never }

export function ModelSetupChoices({ onChoose }: { onChoose: (step: ModelSetupStep) => void }) {
  const t = useTranslate()
  return (
    <div className={styles.choices}>
      <Button size="m" onClick={() => onChoose({ provider: 'deepseek' })}>
        DeepSeek
      </Button>
      <Button size="m" variant="outlined" onClick={() => onChoose({ group: 'official' })}>
        {t('modelOfficialApis')}
      </Button>
      <Button size="m" variant="outlined" onClick={() => onChoose({ group: 'relay' })}>
        {t('modelRelayApis')}
      </Button>
    </div>
  )
}

export function ModelSetupDialog({
  initial,
  onClose,
}: {
  initial?: ModelSetupStep
  onClose: () => void
}) {
  const t = useTranslate()
  const [step, setStep] = useState(initial)
  const [query, setQuery] = useState('')
  const provider = step?.provider
  const group = step?.group
  const needle = query.trim().toLowerCase()
  const shown = (group === 'official' ? officialDeviceProviders : relayDeviceProviders).filter(
    (id) => (id + ' ' + deviceApiPresets[id].label).toLowerCase().includes(needle)
  )
  const groupTitle = group === 'official' ? t('modelOfficialApis') : t('modelRelayApis')
  const providerName =
    provider === 'custom' ? t('modelCustomRelay') : provider ? deviceApiPresets[provider].label : ''
  const title = provider
    ? t('welcomeSetupConnect', { provider: providerName })
    : group
      ? groupTitle
      : t('modelAdd')
  return (
    <Modal
      title={title}
      closable
      onClose={onClose}
      className={styles.dialog}
      headerLeading={
        step && (!initial || (provider && group)) ? (
          <Button
            size="s"
            variant="outlined"
            onClick={() => setStep(provider && group ? { group } : undefined)}
          >
            {t('modelSetupBack')}
          </Button>
        ) : null
      }
    >
      {provider ? (
        <div className="provider-settings">
          <DeviceApiForm key={provider} initialProvider={provider} onConnected={onClose} />
        </div>
      ) : group ? (
        <div className={styles.catalogView}>
          <label>
            {t('deviceProviderSearch')}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          {!shown.length ? <p role="status">{t('deviceNoMatches')}</p> : null}
          <div className={styles.catalog}>
            {shown.map((id) => (
              <Button
                key={id}
                size="m"
                variant="outlined"
                onClick={() => setStep({ group, provider: id })}
              >
                {deviceApiPresets[id].label}
              </Button>
            ))}
            {group === 'relay' ? (
              <Button
                size="m"
                variant="outlined"
                onClick={() => setStep({ group, provider: 'custom' })}
              >
                {t('modelCustomRelay')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <ModelSetupChoices
            onChoose={(next) => {
              setQuery('')
              setStep(next)
            }}
          />
          <div className={styles.secondary}>
            <SharedModelLinkButton onOpen={onClose} />
          </div>
        </>
      )}
    </Modal>
  )
}
