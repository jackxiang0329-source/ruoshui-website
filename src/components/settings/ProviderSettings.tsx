import { isLocalChat } from '../../app/basePath.js'
import { useRef, useState } from 'react'
import {
  emptyNativeTools,
  loadRoutes,
  refreshGateway,
  saveDeviceProfiles,
  selectRoute,
  toggleFavoriteRoute,
  setFallback,
  setGateway,
  setNativeTool,
  useProviders,
} from '../../services/providers.js'
import { deviceApiPresets, isRelayProvider } from '../../services/deviceApi.js'
import { Modal } from '../base/Modal.js'
import { DeviceApiForm } from './DeviceApiForm.js'
import { ModelSetupDialog } from './ModelSetup.js'
import styles from './ModelSetup.module.css'
import { useSettings } from '../../services/settings.js'
import { ApiError } from '../../services/api/client.js'
import { Button } from '../base/Button.js'
import { useInstallApp } from '../../app/install.js'
import { useTranslate } from '../../i18n/index.js'

export const ProviderSettings = () => {
  const chinese = useSettings((state) => state.locale === 'zh-CN')
  const t = (zh: string, en: string) => (chinese ? zh : en)
  const token = useProviders((state) => state.token)
  const routes = useProviders((state) => state.routes)
  const routeId = useProviders((state) => state.routeId)
  const fallback = useProviders((state) => state.fallback)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const { installed, install } = useInstallApp()
  const [helpOpen, setHelpOpen] = useState(false)

  const connect = async () => {
    const value = input.current?.value.trim() || token
    if (!value || busy) {
      return
    }
    setBusy(true)
    setNotice('')
    try {
      const updated = await loadRoutes(value, AbortSignal.timeout(15000))
      setGateway(value, updated)
      if (input.current) {
        input.current.value = ''
      }
      if (!token && updated[0]) {
        selectRoute(updated[0].id)
      }
      setNotice(
        updated.length
          ? t(`已连接 ${updated.length} 个模型。`, `Connected ${updated.length} models.`)
          : t(
              '已连接。请在 Cloudflare 配置至少一个模型及其 API Key。',
              'Connected. Configure a model and its API key in Cloudflare.'
            )
      )
    } catch (error) {
      setNotice(
        error instanceof ApiError && error.status === 401
          ? t('网关口令不匹配。', 'The gateway token is invalid.')
          : error instanceof ApiError && error.status === 503
            ? t(
                '请在 Cloudflare 中配置 APP_ACCESS_TOKEN。',
                'Configure APP_ACCESS_TOKEN in Cloudflare.'
              )
            : t(
                '连接失败，请检查部署和网络。',
                'Could not connect. Check the deployment and network.'
              )
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="provider-settings">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void connect()
        }}
      >
        <label htmlFor="gateway-access-token">
          {t('Cloudflare 网关口令', 'Cloudflare gateway token')}
        </label>
        <div className="provider-settings-row">
          <input
            id="gateway-access-token"
            ref={input}
            type="password"
            autoComplete="off"
            placeholder={token ? t('已保存口令', 'Token saved') : 'APP_ACCESS_TOKEN'}
          />
          <Button type="submit" variant="outlined" size="m" disabled={busy}>
            {busy
              ? t('连接中…', 'Connecting…')
              : token
                ? t('刷新', 'Refresh')
                : t('连接', 'Connect')}
          </Button>
        </div>
      </form>
      {notice ? <p role="status">{notice}</p> : null}
      {routes.length ? (
        <>
          <label htmlFor="settings-model-route">{t('对话模型', 'Chat model')}</label>
          <select
            id="settings-model-route"
            value={routeId}
            onChange={(event) => selectRoute(event.target.value)}
          >
            <option value="">DeepSeek Flash</option>
            {routes.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          {routes.some((route) => route.fallback) ? (
            <label className="provider-check">
              <input
                type="checkbox"
                checked={fallback}
                onChange={(event) => setFallback(event.target.checked)}
              />
              {t('限流或服务繁忙时切换备用模型', 'Use a fallback model on rate limits or overload')}
            </label>
          ) : null}
        </>
      ) : null}
      <div className="provider-settings-row">
        {token ? (
          <Button
            size="m"
            variant="outlined"
            disabled={busy}
            onClick={() => {
              setGateway('', [])
              setNotice('')
            }}
          >
            {t('断开网关', 'Disconnect')}
          </Button>
        ) : null}
        {!installed ? (
          <Button
            size="m"
            variant="outlined"
            onClick={() => {
              if (install) {
                void install()
              } else {
                setHelpOpen((visible) => !visible)
              }
            }}
          >
            {t('安装手机 App', 'Install the app')}
          </Button>
        ) : null}
      </div>
      {helpOpen ? (
        <p>
          {t(
            'iPhone：在 Safari 的分享菜单中选择“添加到主屏幕”。Android：在 Chrome 菜单中选择“安装应用”或“添加到主屏幕”。',
            'On iPhone, use Safari Share → Add to Home Screen. On Android, use Chrome → Install app or Add to Home screen.'
          )}
        </p>
      ) : null}
    </div>
  )
}

export const PrivateModelSettings = () => {
  const t = useTranslate()
  const favorites = useProviders((state) => state.favoriteRoutes)
  const profiles = useProviders((state) => state.deviceProfiles)
  const [adding, setAdding] = useState(false)
  const [editId, setEditId] = useState<string>()
  const [deleteId, setDeleteId] = useState<string>()
  const [deleteFailed, setDeleteFailed] = useState(false)
  const edited = profiles.find(({ id }) => id === editId)
  const deleting = profiles.find(({ id }) => id === deleteId)
  const routes = useProviders((state) => state.routes)
  const routeId = useProviders((state) => state.routeId)
  const enabled = useProviders((state) => state.nativeTools[routeId] ?? emptyNativeTools)
  const presets = useProviders((state) => state.presets)
  const services = useProviders((state) => state.services)
  const sharedSearch = useProviders((state) => state.sharedSearch)
  const route = routes.find(({ id }) => id === routeId)
  const modelStatus = useProviders((state) => state.modelStatus)
  const fallback = useProviders((state) => state.fallback)
  const install = useInstallApp((state) => state.install)

  const replacement =
    deleting && routeId === deleting.id ? routes.find(({ id }) => id !== deleting.id) : undefined

  const deleteModel = () => {
    const current = useProviders.getState()
    if (
      !saveDeviceProfiles(
        current.deviceProfiles.filter(({ id }) => id !== deleteId),
        current.routeId
      )
    ) {
      setDeleteFailed(true)
      return
    }
    setDeleteId(undefined)
  }

  return (
    <div className="provider-settings">
      <div className={styles.listHeading}>
        <strong>{t('modelSaved')}</strong>
        <Button size="m" onClick={() => setAdding(true)}>
          {t('modelAdd')}
        </Button>
      </div>
      {profiles.length ? (
        <ul className={styles.savedModels}>
          {profiles.map((profile) => (
            <li key={profile.id}>
              <div className={styles.savedModelName}>
                <strong>{profile.label}</strong>
                <span>
                  {profile.provider === 'custom'
                    ? t('modelCustomRelay')
                    : deviceApiPresets[profile.provider].label}
                </span>
                {isRelayProvider(profile.provider) ? (
                  <span>
                    {t('deviceRequestedModel', { model: profile.model })}
                    {profile.lastProbe?.model
                      ? ' · ' + t('deviceReportedModel', { model: profile.lastProbe.model })
                      : profile.lastProbe
                        ? ' · ' + t('deviceNoReportedModel')
                        : ''}
                  </span>
                ) : null}
              </div>
              <div className={styles.modelActions}>
                {routeId === profile.id ? (
                  <span className={styles.current}>{t('modelInUse')}</span>
                ) : (
                  <Button size="s" variant="outlined" onClick={() => selectRoute(profile.id)}>
                    {t('modelUse')}
                  </Button>
                )}
                <button
                  type="button"
                  className={styles.favorite}
                  aria-label={t('modelFavoriteAction', { model: profile.label })}
                  aria-pressed={favorites.includes(profile.id)}
                  onClick={() => toggleFavoriteRoute(profile.id)}
                >
                  <span aria-hidden="true">{favorites.includes(profile.id) ? '★' : '☆'}</span>
                </button>
                <Button size="s" variant="outlined" onClick={() => setEditId(profile.id)}>
                  {t('modelEdit')}
                </Button>
                <Button
                  size="s"
                  variant="dangerOutlined"
                  onClick={() => {
                    setDeleteFailed(false)
                    setDeleteId(profile.id)
                  }}
                >
                  {t('delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('modelNoSaved')}</p>
      )}
      {isLocalChat ? <p>{t('localModeApiNotice')}</p> : null}
      {adding ? <ModelSetupDialog onClose={() => setAdding(false)} /> : null}
      {edited ? (
        <Modal
          title={t('modelEditTitle', { model: edited.label })}
          closable
          onClose={() => setEditId(undefined)}
          className={styles.dialog}
        >
          <div className="provider-settings">
            <DeviceApiForm
              key={edited.id}
              initialProvider={edited.provider}
              profileId={edited.id}
              onConnected={() => setEditId(undefined)}
            />
          </div>
        </Modal>
      ) : null}
      {deleting ? (
        <Modal
          title={t('modelDeleteTitle', { model: deleting.label })}
          closable
          onClose={() => setDeleteId(undefined)}
          className={styles.dialog}
          footer={
            <div className={styles.modelActions}>
              <Button size="m" variant="outlined" autoFocus onClick={() => setDeleteId(undefined)}>
                {t('cancel')}
              </Button>
              <Button size="m" variant="danger" onClick={deleteModel}>
                {t('delete')}
              </Button>
            </div>
          }
        >
          <div className="provider-settings">
            <p>{t('modelDeleteDescription')}</p>
            {replacement ? (
              <p>{t('modelDeleteReplacement', { model: replacement.label })}</p>
            ) : null}
            {deleteFailed ? <p role="alert">{t('modelDeleteFailed')}</p> : null}
          </div>
        </Modal>
      ) : null}
      {modelStatus === 'loading' ? <p role="status">{t('loadingModels')}</p> : null}
      {modelStatus === 'error' ? <p role="status">{t('privateModelsLoadFailed')}</p> : null}
      {!isLocalChat && modelStatus === 'ready' && !routes.length ? (
        <p>{t('privateModelsUnconfigured')}</p>
      ) : null}
      {route ? <p>{t('modelActiveName', { model: route.label })}</p> : null}
      {route || !isLocalChat || install ? (
        <details className={styles.modelAdvanced}>
          <summary>{t('modelAdvanced')}</summary>
          {!isLocalChat && modelStatus === 'ready' ? (
            <p>{t(sharedSearch ? 'sharedWebSearchReady' : 'sharedWebSearchSetup')}</p>
          ) : null}
          {route ? (
            <div>
              <p>
                {[
                  route.thinking && t('thinkingSwitch'),
                  route.search &&
                    t(route.searchMode === 'shared' ? 'sharedWebSearchLabel' : 'search'),
                  route.images && t('modelImages'),
                  route.pdf && 'PDF',
                  route.video && t('modelVideo'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {route.readLinks ? (
                <label className="provider-check">
                  <input
                    type="checkbox"
                    checked={enabled.readLinks}
                    onChange={(event) =>
                      setNativeTool(routeId, 'readLinks', event.currentTarget.checked)
                    }
                  />
                  {t('modelReadLinks')}
                </label>
              ) : null}
              {route.codeExecution ? (
                <label className="provider-check">
                  <input
                    type="checkbox"
                    checked={enabled.codeExecution}
                    onChange={(event) =>
                      setNativeTool(routeId, 'codeExecution', event.currentTarget.checked)
                    }
                  />
                  {t('modelCodeExecution')}
                </label>
              ) : null}
              {route.readLinks || route.codeExecution ? <p>{t('modelToolsProvider')}</p> : null}
            </div>
          ) : null}
          {presets.length ? (
            <details>
              <summary>{t('modelProvidersGuide')}</summary>
              <ul>
                {presets.map((preset) => (
                  <li key={preset.id}>
                    {preset.label} ·{' '}
                    {t(preset.ready ? 'modelProviderReady' : 'modelProviderUnconfigured')} ·{' '}
                    <code>{preset.keyEnv}</code>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {services.length ? (
            <details>
              <summary>{t('modelCompatibleGuide')}</summary>
              <p>{t('modelCloudflareSecrets')}</p>
              <ul>
                {services.map((service) => (
                  <li key={service.id}>
                    <strong>{service.label}</strong>
                    {' · '}
                    <code>{service.keyEnv}</code>
                    {' · '}
                    {t(
                      service.state === 'ready'
                        ? 'modelProviderReady'
                        : service.state === 'unavailable'
                          ? 'modelCatalogUnavailable'
                          : service.state === 'invalid'
                            ? 'modelServiceInvalid'
                            : 'modelProviderUnconfigured'
                    )}
                    {service.status ? ` (HTTP ${service.status})` : ''}
                    {service.state === 'ready'
                      ? ` · ${t('modelCatalogCount', { count: service.models.length })}`
                      : ''}
                  </li>
                ))}
              </ul>
              <p>
                {t('modelRelayBase')} <code>RELAY_BASE_URL=https://relay.example/v1</code>
              </p>
              <p>
                {t('modelRelayIds')} <code>RELAY_MODEL_IDS=model-a,model-b</code>
              </p>
              <p>
                <a href="https://notebooks.amd.com/tokenlab" target="_blank" rel="noreferrer">
                  AMD Token Lab
                </a>
                {' · '}
                <a
                  href="https://developer.amd.com.cn/radeon/tokenfactory"
                  target="_blank"
                  rel="noreferrer"
                >
                  AMD Token Factory
                </a>
              </p>
            </details>
          ) : null}
          {routes.some((route) => route.fallback) ? (
            <label className="provider-check">
              <input
                type="checkbox"
                checked={fallback}
                onChange={(event) => setFallback(event.target.checked)}
              />
              {t('privateModelFallback')}
            </label>
          ) : null}
          <div className="provider-settings-row">
            {!isLocalChat ? (
              <Button
                size="m"
                variant="outlined"
                disabled={modelStatus === 'loading'}
                onClick={() => void refreshGateway(true)}
              >
                {t('reloadPrivateModels')}
              </Button>
            ) : null}
            {install ? (
              <Button size="m" variant="outlined" onClick={() => void install()}>
                {t('installPrivateChat')}
              </Button>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  )
}
