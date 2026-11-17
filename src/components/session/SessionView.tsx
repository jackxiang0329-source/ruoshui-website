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
  nativeInputLayout,
}: {
  session: Session
  streaming: boolean
  siderCollapsed: boolean
  nativeInputLayout: boolean
}) => {
  const t = useTranslate()
  const title = session.title || t('untitledChat')
  const composer = (
    <div className={styles.inputContainer}>
      <ChatInput sessionId={session.id} />
      <div className={styles.caveat}>{t('contentCaveat')}</div>
    </div>
  )
  return (
    <div className={styles.view}>
      <ChatHeader title={title} siderCollapsed={siderCollapsed} streaming={streaming} />
      {nativeInputLayout ? composer : null}
      <MessageList session={session} streaming={streaming} />
      {nativeInputLayout ? null : composer}
    </div>
  )
}
