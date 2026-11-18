import clsx from 'clsx'
import { isAndroidShell } from '../../app/install.js'
import { useIsMobile } from '../../app/viewport.js'
import { useTranslate } from '../../i18n/index.js'
import { newChat, useChatStore } from '../../services/chat/store.js'
import { selectRoute, useProviders } from '../../services/providers.js'
import { IconButton } from '../base/IconButton.js'
import { IconChevronDownOutline14, IconMenuOutline20, IconNewChatOutline20 } from '../base/icons.js'
import { isLocalChat } from '../../app/basePath.js'
import { openTool } from '../tools/toolState.js'
import { openSettings } from '../settings/settingsDialogState.js'
import { openMobileSider } from '../sider/mobileSiderState.js'
import styles from './ChatHeader.module.css'

const ModelPicker = ({ disabled }: { disabled: boolean }) => {
  const t = useTranslate()
  const routeId = useProviders((state) => state.routeId)
  const routes = useProviders((state) => state.routes)
  const favorites = useProviders((state) => state.favoriteRoutes)
  const favoriteRoutes = routes.filter(({ id }) => favorites.includes(id))
  const options = routes
    .filter(({ id }) => !favorites.includes(id))
    .map(({ id, label }) => (
      <option key={id} value={id}>
        {label}
      </option>
    ))
  const modelStatus = useProviders((state) => state.modelStatus)
  const placeholder = modelStatus === 'loading' ? t('loadingModels') : t('privateModels')
  return (
    <label className={styles.model}>
      <select
        aria-label={t('chatModel')}
        value={routeId}
        disabled={disabled}
        onChange={(event) => {
          const model = event.currentTarget.value
          if (model === ':settings') {
            event.currentTarget.value = routeId
            openSettings('models')
          } else {
            selectRoute(model)
          }
        }}
      >
        {!__PRIVATE_CHAT__ || !routeId ? (
          <option value="" disabled={__PRIVATE_CHAT__}>
            {__PRIVATE_CHAT__ ? placeholder : 'DeepSeek Flash'}
          </option>
        ) : null}
        {routeId && !routes.some(({ id }) => id === routeId) ? (
          <option value={routeId}>{t('loadingModels')}</option>
        ) : null}
        {favoriteRoutes.length ? (
          <>
            <optgroup label={t('modelFavorites')}>
              {favoriteRoutes.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
            {options.length ? <optgroup label={t('modelOthers')}>{options}</optgroup> : null}
          </>
        ) : (
          options
        )}
        <option value=":settings">{t('providerSettings')}</option>
      </select>
      <span aria-hidden="true">
        <IconChevronDownOutline14 />
      </span>
    </label>
  )
}

export const ChatHeader = ({
  title,
  siderCollapsed = false,
  streaming = false,
}: {
  title?: string
  siderCollapsed?: boolean
  streaming?: boolean
}) => {
  const t = useTranslate()
  const compact = useIsMobile()
  const android = __PRIVATE_CHAT__ && isAndroidShell()
  const androidPhone = android && compact
  const hasRoutes = useProviders((state) => state.routes.length > 0)
  const importingHistory = useChatStore((state) => state.importingHistory)
  const newChatButton =
    compact && title ? (
      <IconButton
        size="xl"
        tone="primary"
        icon={<IconNewChatOutline20 />}
        aria-label={t('newChat')}
        onClick={newChat}
      />
    ) : null

  return (
    <header
      className={clsx(
        styles.header,
        compact && styles.compact,
        androidPhone && styles.androidHeader,
        siderCollapsed && styles.withCollapsedSider
      )}
    >
      {compact ? (
        <IconButton
          size="xl"
          tone="primary"
          icon={<IconMenuOutline20 />}
          aria-label={t('expandSiderbarButton')}
          onClick={openMobileSider}
        />
      ) : null}
      {androidPhone ? (
        <div className={styles.androidCenter}>
          {title ? (
            <div className={styles.title} title={title}>
              {title}
            </div>
          ) : null}
          {hasRoutes ? (
            <ModelPicker disabled={streaming || importingHistory} />
          ) : title ? (
            <button type="button" className={styles.tools} onClick={() => openSettings('models')}>
              {t('androidConnectModel')}
            </button>
          ) : (
            <span className={styles.androidName}>{t('appName')}</span>
          )}
        </div>
      ) : (
        <>
          {title ? (
            <div className={styles.title} title={title}>
              {title}
            </div>
          ) : null}
          <div className={styles.actions}>
            {__PRIVATE_CHAT__ && !android ? (
              <button
                type="button"
                className={styles.tools}
                onClick={() => openTool(isLocalChat ? 'latex' : 'github')}
              >
                {t('chatTools')}
              </button>
            ) : null}
            <ModelPicker disabled={streaming || importingHistory} />
            {newChatButton}
          </div>
        </>
      )}
      {androidPhone
        ? (newChatButton ?? <span className={styles.headerSpacer} aria-hidden="true" />)
        : null}
    </header>
  )
}
