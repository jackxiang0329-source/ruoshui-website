import { appBasePath, appUrl, browserChatPath } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { ChatHeader } from './ChatHeader.js'
import styles from './Welcome.module.css'

export const Welcome = ({ siderCollapsed }: { siderCollapsed: boolean }) => {
  const t = useTranslate()
  return (
    <div className={styles.container}>
      <ChatHeader siderCollapsed={siderCollapsed} />
      <div className={styles.welcome}>
        <div className={styles.greeting}>
          {__PRIVATE_CHAT__ ? (
            <>
              <img
                className={styles.brandImage}
                src={
                  appBasePath === browserChatPath ? '/chat/icon-192.png' : appUrl('icon-192.png')
                }
                width={76}
                height={76}
                alt=""
              />
              <h1 className={styles.brandTitle}>{t('appName')}</h1>
              <p className={styles.brandSlogan}>{t('brandSlogan')}</p>
            </>
          ) : (
            t('welcomeMessageChat250808')
          )}
        </div>
        <ChatInput sessionId={null} />
        <div className={styles.caveat}>{t('contentCaveat')}</div>
      </div>
    </div>
  )
}
