import { isAndroidShell } from '../../app/install.js'
import { useTranslate } from '../../i18n/index.js'
import type { Session } from '../../services/chat/types.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { MessageList } from '../messages/MessageList.js'
import { ChatHeader } from './ChatHeader.js'
import styles from './SessionView.module.css'

export const SessionView = ({
  session,
  streaming,
  siderCollapsed,
}: {
  session: Session
  streaming: boolean
  siderCollapsed: boolean
}) => {
  const t = useTranslate()
  const title = session.title || t('untitledChat')
  const composer = (
    <div className={styles.inputContainer}>
      <ChatInput sessionId={session.id} />
      {__PRIVATE_CHAT__ && isAndroidShell() ? null : (
        <div className={styles.caveat}>{t('contentCaveat')}</div>
      )}
    </div>
  )
  return (
    <div className={styles.view}>
      <ChatHeader title={title} siderCollapsed={siderCollapsed} streaming={streaming} />
      <MessageList key={session.id} session={session} streaming={streaming} />
      {composer}
    </div>
  )
}
