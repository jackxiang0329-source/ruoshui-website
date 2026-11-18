import { isLocalChat } from './basePath.js'
import { isAndroidShell } from './install.js'
import { useEffect } from 'react'
import { useTranslate } from '../i18n/index.js'
import { bindCloudHistory } from '../services/chat/cloudHistory.js'
import { useSettings } from '../services/settings.js'
import { useChatViewport, useIsMobile, usePrimaryTouch } from './viewport.js'
import {
  bindChatPersistence,
  initChat,
  retrySaveSessions,
  selectSession,
  useChatStore,
} from '../services/chat/store.js'
import { SearchPanel } from '../components/search/SearchPanel.js'
import { closeSearchPanel } from '../components/search/searchPanelState.js'
import { SessionView } from '../components/session/SessionView.js'
import { ChatHeader } from '../components/session/ChatHeader.js'
import { Welcome } from '../components/session/Welcome.js'
import { hasDeviceApi, useProviders } from '../services/providers.js'
import { openSettings } from '../components/settings/settingsDialogState.js'
import { SharedModelSetup } from '../components/settings/SharedModelSetup.js'
import { SettingsDialog } from '../components/settings/SettingsDialog.js'
import { ChatTools } from '../components/tools/ChatTools.js'
import { Toast } from '../components/base/Toast.js'
import { showToast } from '../components/base/toastState.js'
import { onUploadNotice } from '../services/attachments.js'
import { Button } from '../components/base/Button.js'
import { stopReadAloud } from '../services/speech/readAloud.js'
import { CollapsedSider } from '../components/sider/CollapsedSider.js'
import { closeMobileSider } from '../components/sider/mobileSiderState.js'
import { useMobileHistorySwipe } from '../components/sider/useMobileHistorySwipe.js'
import { MobileSider, Sider } from '../components/sider/Sider.js'
import styles from './App.module.css'

export const App = () => {
  const t = useTranslate()
  const android = __PRIVATE_CHAT__ && isAndroidShell()
  const isMobile = useIsMobile()
  const touch = usePrimaryTouch()
  const frame = useChatViewport(isMobile, touch)
  useMobileHistorySwipe(frame, isMobile)
  const locale = useSettings((state) => state.locale)
  const chatFontSize = useSettings((state) => state.chatFontSize)
  // 移动端侧边栏以独立抽屉管理开合状态
  const siderCollapsed = useSettings((state) => state.siderCollapsed) && !isMobile
  const ready = useChatStore((state) => state.ready)
  const initError = useChatStore((state) => state.initError)
  const saveError = useChatStore((state) => Object.values(state.sessionSaveErrors).some(Boolean))
  const importingHistory = useChatStore((state) => state.importingHistory)
  const session = useChatStore((state) =>
    state.activeId !== null && Object.hasOwn(state.sessionCache, state.activeId)
      ? state.sessionCache[state.activeId]
      : undefined
  )
  const sessionLoadError = useChatStore((state) =>
    state.activeId === null ? false : state.sessionLoadErrors[state.activeId] === true
  )
  const streaming = useChatStore((state) =>
    state.activeId === null ? false : Object.hasOwn(state.streaming, state.activeId)
  )
  const activeId = useChatStore((state) => state.activeId)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => {
    document.body.dataset.chatFontSize = chatFontSize
  }, [chatFontSize])

  // 文件数、存储空间达到上限时，附件上只显示「上传失败」，原因用 toast 说明
  useEffect(() => onUploadNotice(showToast), [])
  useEffect(bindChatPersistence, [])
  useEffect(bindCloudHistory, [])

  // 搜索结果面板只属于当前会话
  useEffect(closeSearchPanel, [activeId])
  // 切换会话时停止朗读
  useEffect(stopReadAloud, [activeId])
  // 移动端选中会话、切换布局后收起抽屉
  useEffect(closeMobileSider, [activeId, isMobile])

  useEffect(() => {
    void initChat()
  }, [])

  return (
    <>
      <div
        ref={frame}
        className={styles.frame}
        data-mobile-viewport={isMobile ? '' : undefined}
        data-android-shell={android ? '' : undefined}
      >
        {isMobile ? <MobileSider /> : siderCollapsed ? null : <Sider />}
        <main className={styles.main} data-history-swipe={isMobile ? 'chat' : undefined}>
          {isLocalChat && !android ? <LocalModeNotice showApiShortcut={activeId !== null} /> : null}
          {saveError ? (
            <div className={styles.saveError} role="alert">
              <span>{t('sessionSaveFailed')}</span>
              <Button
                variant="outlined"
                size="s"
                disabled={importingHistory}
                onClick={retrySaveSessions}
              >
                {t('retry')}
              </Button>
            </div>
          ) : null}
          <div className={styles.content}>
            {siderCollapsed ? <CollapsedSider /> : null}
            {!ready || (activeId !== null && !session) ? (
              <div className={styles.loadingView}>
                <ChatHeader siderCollapsed={siderCollapsed} />
                <div className={styles.loadingState} role="status" aria-live="polite">
                  <span>
                    {(!ready ? initError : sessionLoadError)
                      ? t(!ready ? 'sessionListLoadFailed' : 'sessionLoadFailed')
                      : t('sessionLoading')}
                  </span>
                  {(!ready ? initError : sessionLoadError) ? (
                    <Button
                      variant="outlined"
                      size="m"
                      onClick={() => {
                        if (!ready) {
                          void initChat()
                        } else if (activeId !== null) {
                          selectSession(activeId)
                        }
                      }}
                    >
                      {t('retry')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : session ? (
              <SessionView
                session={session}
                streaming={streaming}
                siderCollapsed={siderCollapsed}
              />
            ) : (
              <Welcome siderCollapsed={siderCollapsed} />
            )}
          </div>
        </main>
        <SearchPanel />
      </div>
      <SettingsDialog />
      {__PRIVATE_CHAT__ ? <SharedModelSetup /> : null}
      {__PRIVATE_CHAT__ ? <ChatTools /> : null}
      <Toast />
    </>
  )
}

const LocalModeNotice = ({ showApiShortcut }: { showApiShortcut: boolean }) => {
  const t = useTranslate()
  const configured = useProviders((state) => hasDeviceApi(state.routeId))
  return (
    <aside className={styles.localModeNotice}>
      <span>{t('localModeNotice')}</span>
      {!showApiShortcut || configured ? null : (
        <Button variant="outlined" size="s" onClick={() => openSettings('models')}>
          {t('localModeConfigureApi')}
        </Button>
      )}
    </aside>
  )
}
