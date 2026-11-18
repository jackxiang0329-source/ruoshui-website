import { appBasePath, appUrl, browserChatPath, isLocalChat } from '../../app/basePath.js'
import { isAndroidShell } from '../../app/install.js'
import { useTranslate } from '../../i18n/index.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { hasDeviceApi, useProviders } from '../../services/providers.js'
import { WelcomeApiSetup } from './WelcomeApiSetup.js'
import { ChatHeader } from './ChatHeader.js'
import styles from './Welcome.module.css'

export const Welcome = ({ siderCollapsed }: { siderCollapsed: boolean }) => {
  const t = useTranslate()
  const android = __PRIVATE_CHAT__ && isAndroidShell()
  const showSetup = useProviders(
    (state) =>
      __PRIVATE_CHAT__ &&
      state.modelStatus !== 'loading' &&
      (isLocalChat ? !hasDeviceApi(state.routeId) : state.routes.length === 0)
  )
  const greeting = (
    <div className={styles.greeting}>
      {__PRIVATE_CHAT__ ? (
        <>
          <img
            className={styles.brandImage}
            src={appBasePath === browserChatPath ? '/chat/icon-192.png' : appUrl('icon-192.png')}
            width={76}
            height={76}
            alt=""
          />

          <h1 className={styles.brandSlogan}>{t('brandSlogan')}</h1>
        </>
      ) : (
        t('welcomeMessageChat250808')
      )}
    </div>
  )
  return (
    <div className={styles.container}>
      <ChatHeader siderCollapsed={siderCollapsed} />
      <div className={styles.welcome}>
        {android && showSetup ? (
          <div className={styles.setupCenter}>
            {greeting}
            <WelcomeApiSetup compact />
          </div>
        ) : (
          <>
            {greeting}
            {showSetup ? <WelcomeApiSetup /> : <ChatInput sessionId={null} />}
            <div className={styles.caveat}>{t('contentCaveat')}</div>
          </>
        )}
      </div>
    </div>
  )
}
