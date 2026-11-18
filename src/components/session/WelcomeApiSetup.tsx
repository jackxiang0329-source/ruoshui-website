import { useState } from 'react'
import { isLocalChat } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import { SharedModelLinkButton } from '../settings/SharedModelSetup.js'
import { ModelSetupChoices, ModelSetupDialog, type ModelSetupStep } from '../settings/ModelSetup.js'
import styles from './Welcome.module.css'

export function WelcomeApiSetup({ compact = false }: { compact?: boolean }) {
  const t = useTranslate()
  const [step, setStep] = useState<ModelSetupStep>()
  return (
    <section
      className={compact ? styles.compactSetup : styles.apiSetup}
      aria-label={t('welcomeSetupHeading')}
    >
      {compact ? null : <h2>{t('androidConnectModel')}</h2>}
      <ModelSetupChoices onChoose={setStep} />
      {compact && isLocalChat ? <p>{t('androidLocalHistory')}</p> : null}
      <details className={styles.setupImport}>
        <summary>{t('modelOtherSignIn')}</summary>
        <SharedModelLinkButton />
        {isLocalChat ? <a href="/chat/login">{t('localModeTokenLogin')}</a> : null}
      </details>
      {step ? <ModelSetupDialog initial={step} onClose={() => setStep(undefined)} /> : null}
    </section>
  )
}
