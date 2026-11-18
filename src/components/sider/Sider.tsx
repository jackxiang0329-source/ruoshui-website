import clsx from 'clsx'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { isAndroidShell } from '../../app/install.js'
import { openTool } from '../tools/toolState.js'
import { appBasePath, isLocalChat } from '../../app/basePath.js'
import { useTranslate } from '../../i18n/index.js'
import {
  IconPanelLeftOutline16,
  IconSearchOutline16,
  IconSettingsOutline16,
  NewChatIcon,
} from '../base/icons.js'
import { setSiderCollapsed } from '../../services/settings.js'
import { searchHistory } from '../../services/chat/searchHistory.js'
import { groupSessions } from '../../services/chat/sessionGroups.js'
import { newChat, removeSession, useChatStore } from '../../services/chat/store.js'
import type { SessionSummary } from '../../services/chat/types.js'
import { Button } from '../base/Button.js'
import { IconButton } from '../base/IconButton.js'
import { Modal } from '../base/Modal.js'
import { showToast } from '../base/toastState.js'
import { openSettings } from '../settings/settingsDialogState.js'
import { closeMobileSider, useMobileSider } from './mobileSiderState.js'
import { SessionItem } from './SessionItem.js'
import styles from './Sider.module.css'

/** 展开的侧边栏：名称与收起按钮、开启新对话、按时间分组的会话列表、底部设置；移动端放在抽屉里，收起按钮关闭抽屉 */
export const Sider = memo(function Sider({ mobile = false }: { mobile?: boolean }) {
  const t = useTranslate()
  const sessions = useChatStore((state) => state.sessions)
  const activeId = useChatStore((state) => state.activeId)
  const [now, setNow] = useState(Date.now)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<Set<string> | null>(null)
  const [searchFailed, setSearchFailed] = useState(false)
  const closeTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  const searching = Boolean(query.trim())
  const displayed = useMemo(
    () => (searching ? sessions.filter(({ id }) => matches?.has(id)) : sessions),
    [searching, sessions, matches]
  )
  const groups = useMemo(() => groupSessions(displayed, now, t), [displayed, now, t])

  useEffect(() => {
    if (!query.trim()) {
      return
    }
    const abort = new AbortController()
    const timer = window.setTimeout(() => {
      void searchHistory(sessions, query, abort.signal)
        .then((results) => {
          if (!abort.signal.aborted) {
            setMatches(results)
            setSearchFailed(false)
          }
        })
        .catch(() => {
          if (!abort.signal.aborted) {
            setSearchFailed(true)
          }
        })
    }, 160)
    return () => {
      window.clearTimeout(timer)
      abort.abort()
    }
  }, [query, sessions])
  const [deleting, setDeleting] = useState<SessionSummary | null>(null)
  const [deletePending, setDeletePending] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => {
      clearTimeout(timer)
      const time = Date.now()
      setNow(time)
      const midnight = new Date(time).setHours(24, 0, 0, 0)
      timer = setTimeout(refresh, midnight - time)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }
    refresh()
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const searchField = (
    <label className={styles.historySearch}>
      <span aria-hidden="true">
        <IconSearchOutline16 />
      </span>
      <input
        type="search"
        aria-label={t('historySearch')}
        placeholder={t('historySearch')}
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value)
          setMatches(null)
          setSearchFailed(false)
        }}
      />
    </label>
  )

  return (
    <div className={clsx(styles.sider, mobile && styles.mobile)}>
      <div className={styles.top}>
        <div className={styles.appName}>{t('appName')}</div>
        <IconButton
          size="m"
          icon={<IconPanelLeftOutline16 />}
          tooltip={t('collapseSiderbarButton')}
          tooltipPlacement="bottom"
          onPointerUp={(event) => {
            if (mobile && event.pointerType === 'touch') {
              const bounds = event.currentTarget.getBoundingClientRect()
              if (
                event.clientX >= bounds.left &&
                event.clientX <= bounds.right &&
                event.clientY >= bounds.top &&
                event.clientY <= bounds.bottom
              ) {
                // Let the browser's click run before closing. Some touch browsers skip it after a swipe.
                window.clearTimeout(closeTimer.current)
                closeTimer.current = window.setTimeout(closeMobileSider, 80)
              }
            }
          }}
          onClick={() => {
            window.clearTimeout(closeTimer.current)
            if (mobile) {
              closeMobileSider()
            } else {
              setSiderCollapsed(true)
            }
          }}
        />
      </div>
      {mobile ? searchField : null}
      <button
        type="button"
        className={styles.newChat}
        onClick={() => {
          newChat()
          closeMobileSider()
        }}
      >
        <span className={styles.newChatIcon}>
          <NewChatIcon />
        </span>
        {t('newChat')}
      </button>
      {mobile ? null : searchField}
      <div className={styles.listWrap}>
        <div className={styles.list}>
          {searching && (searchFailed || !matches || matches.size === 0) ? (
            <p className={styles.historySearchState} role="status">
              {t(
                searchFailed
                  ? 'historySearchFailed'
                  : matches
                    ? 'historyNoMatches'
                    : 'historySearching'
              )}
            </p>
          ) : null}
          {groups.map((group) => (
            <div key={group.key} className={styles.section}>
              <div className={styles.sectionHeader}>{group.label}</div>
              {group.sessions.map((session) => (
                <SessionItem
                  key={session.id}
                  session={session}
                  active={session.id === activeId}
                  onDelete={() => setDeleting(session)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      {__PRIVATE_CHAT__ && isAndroidShell() ? (
        <button
          type="button"
          className={clsx(styles.settings, styles.tools)}
          onClick={() => {
            if (mobile) {
              closeMobileSider()
            }
            openTool(isLocalChat ? 'latex' : 'github')
          }}
        >
          {t('chatTools')}
        </button>
      ) : null}
      <div className={styles.bottom}>
        {appBasePath !== '/' ? (
          <a className="study-return-link" href="/">
            {t('backToStudy')}
          </a>
        ) : null}
        <button
          type="button"
          className={styles.settings}
          onClick={() => openSettings(mobile ? 'overview' : 'general')}
        >
          <span className={styles.settingsIcon}>
            <IconSettingsOutline16 />
          </span>
          <span className={styles.settingsLabel}>{t('settings')}</span>
        </button>
      </div>
      {deleting ? (
        <Modal
          title={t('deleteSessionModalContentTitle')}
          onClose={() => {
            if (!deletePending) {
              setDeleting(null)
            }
          }}
          footer={
            <>
              <Button variant="outlined" disabled={deletePending} onClick={() => setDeleting(null)}>
                {t('cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={deletePending}
                onClick={async () => {
                  setDeletePending(true)
                  try {
                    if (await removeSession(deleting.id)) {
                      setDeleting(null)
                    } else {
                      showToast({ key: 'sessionDeleteFailed', type: 'error' })
                    }
                  } finally {
                    setDeletePending(false)
                  }
                }}
              >
                {t('delete')}
              </Button>
            </>
          }
        >
          {t('deleteSessionWithFilesDescription')}
        </Modal>
      ) : null}
    </div>
  )
})

/** Keep the drawer mounted so starting a drag requires only a transform. */
export const MobileSider = () => {
  const open = useMobileSider((state) => state.open)
  return (
    <>
      <div
        className={styles.drawerMask}
        data-open={open || undefined}
        data-history-swipe="history"
        onClick={closeMobileSider}
      />
      <div
        className={styles.drawer}
        data-open={open || undefined}
        data-history-drawer=""
        data-history-swipe="history"
        aria-hidden={!open}
        ref={(node) => {
          if (node) {
            node.inert = !open
          }
        }}
      >
        <Sider mobile />
      </div>
    </>
  )
}
