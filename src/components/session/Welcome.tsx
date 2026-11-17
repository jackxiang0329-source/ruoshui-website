import { useTranslate } from '../../i18n/index.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { ChatHeader } from './ChatHeader.js'
import styles from './Welcome.module.css'

export const Welcome = ({
  siderCollapsed,
  nativeInputLayout,
}: {
  siderCollapsed: boolean
  nativeInputLayout: boolean
}) => {
  const t = useTranslate()
  const greeting = <div className={styles.greeting}>{t('welcomeMessageChat250808')}</div>
  return (
    <div className={styles.container}>
      <ChatHeader siderCollapsed={siderCollapsed} />
      <div className={styles.welcome}>
        {nativeInputLayout ? null : greeting}
        <ChatInput sessionId={null} />
        <div className={styles.caveat}>{t('contentCaveat')}</div>
        {nativeInputLayout ? greeting : null}
      </div>
    </div>
  )
}
