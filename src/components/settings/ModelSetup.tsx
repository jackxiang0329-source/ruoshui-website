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
  const provider = step?.provider
  const group = step?.group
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
        <div className={styles.catalog}>
          {(group === 'official' ? officialDeviceProviders : relayDeviceProviders).map((id) => (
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
      ) : (
        <>
          <ModelSetupChoices onChoose={setStep} />
          <div className={styles.secondary}>
            <SharedModelLinkButton onOpen={onClose} />
          </div>
        </>
      )}
    </Modal>
  )
}
