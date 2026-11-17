import { useRef, useState } from 'react'
import {
  emptyNativeTools,
  deviceProviderDefaults,
  loadRoutes,
  refreshGateway,
  selectRoute,
  saveDeviceApi,
  setFallback,
  setGateway,
  setNativeTool,
  useProviders,
  type DeviceApi,
} from '../../services/providers.js'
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

  return (
    <div className="provider-settings">
      <DeviceApiForm />
      {modelStatus === 'loading' ? <p role="status">{t('loadingModels')}</p> : null}
      {modelStatus === 'error' ? <p role="status">{t('privateModelsLoadFailed')}</p> : null}
      {modelStatus === 'ready' && !routes.length ? <p>{t('privateModelsUnconfigured')}</p> : null}
      {modelStatus === 'ready' ? (
        <p>{t(sharedSearch ? 'sharedWebSearchReady' : 'sharedWebSearchSetup')}</p>
      ) : null}
      {route ? (
        <div>
          <strong>{route.label}</strong>
          <p>
            {[
              route.thinking && t('thinkingSwitch'),
              route.search && t(route.searchMode === 'shared' ? 'sharedWebSearchLabel' : 'search'),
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
        <Button
          size="m"
          variant="outlined"
          disabled={modelStatus === 'loading'}
          onClick={() => void refreshGateway(true)}
        >
          {t('reloadPrivateModels')}
        </Button>
        {install ? (
          <Button size="m" variant="outlined" onClick={() => void install()}>
            {t('installPrivateChat')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function DeviceApiForm() {
  const chinese = useSettings((state) => state.locale === 'zh-CN')
  const saved = useProviders((state) => state.deviceApi)
  const t = (zh: string, en: string) => (chinese ? zh : en)
  const [provider, setProvider] = useState<DeviceApi['provider']>(saved?.provider ?? 'deepseek')
  const [model, setModel] = useState(saved?.model ?? deviceProviderDefaults.deepseek)
  const [key, setKey] = useState('')
  const [images, setImages] = useState(saved?.images ?? false)
  const [notice, setNotice] = useState('')
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const apiKey = key.trim() || (saved?.provider === provider ? saved.key : '')
        const id = model.trim()
        if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/.test(id) || !/^[!-~]{1,512}$/.test(apiKey)) {
          setNotice(t('请输入有效的模型 ID 和 API Key。', 'Enter a valid model ID and API key.'))
          return
        }
        saveDeviceApi({ provider, model: id, key: apiKey, images })
        setKey('')
        setNotice(
          t('已保存到这个浏览器，并切换到本机 API。', 'Saved in this browser and selected.')
        )
      }}
    >
      <strong>{t('本机 API 配置', 'Device API configuration')}</strong>
      <p>
        {t(
          '密钥保存在本机。发送时本站仅用该密钥向所选服务商发起请求。',
          'The key is stored on this device and used to forward requests to the chosen provider.'
        )}
      </p>
      <label>
        {t('API 服务商', 'API provider')}
        <select
          value={provider}
          onChange={(event) => {
            const next = event.currentTarget.value as DeviceApi['provider']
            setProvider(next)
            setModel(deviceProviderDefaults[next])
            setKey('')
            setImages(false)
            setNotice('')
          }}
        >
          <option value="deepseek">DeepSeek</option>
          <option value="openai">OpenAI</option>
          <option value="openrouter">OpenRouter</option>
        </select>
      </label>
      <label>
        {t('模型 ID', 'Model ID')}
        <input
          value={model}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => setModel(event.currentTarget.value)}
        />
      </label>
      <label>
        API Key
        <input
          type="password"
          value={key}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={
            saved?.provider === provider
              ? t('已保存，留空保留原密钥', 'Saved. Leave blank to keep.')
              : ''
          }
          onChange={(event) => setKey(event.currentTarget.value)}
        />
      </label>
      {provider !== 'deepseek' ? (
        <label className="provider-check">
          <input
            type="checkbox"
            checked={images}
            onChange={(event) => setImages(event.currentTarget.checked)}
          />
          {t('所选模型支持识图', 'The selected model accepts images')}
        </label>
      ) : null}
      <div className="provider-settings-row">
        <Button size="m" type="submit">
          {t('保存并使用', 'Save and use')}
        </Button>
        {saved ? (
          <Button
            size="m"
            variant="outlined"
            onClick={() => {
              saveDeviceApi(null)
              setKey('')
              setNotice(t('已移除本机保存的 API Key。', 'Removed the device API key.'))
            }}
          >
            {t('移除本机配置', 'Remove device configuration')}
          </Button>
        ) : null}
      </div>
      {notice ? <p role="status">{notice}</p> : null}
    </form>
  )
}
