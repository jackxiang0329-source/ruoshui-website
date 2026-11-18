import { isLocalChat } from '../../app/basePath.js'
import { useEffect, useRef, useState } from 'react'
import {
  emptyNativeTools,
  loadRoutes,
  refreshGateway,
  selectRoute,
  saveDeviceProfiles,
  setFallback,
  setGateway,
  setNativeTool,
  useProviders,
} from '../../services/providers.js'
import {
  compatibleEndpoint,
  deviceApiPresets,
  deviceEndpoint,
  deviceModelPattern,
  deviceRoutePrefix,
  type DeviceConnection,
  type DeviceMode,
  type DeviceModel,
  type DeviceProvider,
} from '../../services/deviceApi.js'
import { createDeviceApiLink, type SharedDeviceApi } from '../../services/deviceApiShare.js'
import { copyText } from '../../utils/clipboard.js'
import { createId } from '../../utils/id.js'
import { useSettings } from '../../services/settings.js'
import { ApiError } from '../../services/api/client.js'
import { loadDeviceModels, testDeviceConnection } from '../../services/api/gateway.js'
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
      {isLocalChat ? <p>{t('localModeApiNotice')}</p> : null}
      <DeviceApiForm />
      {modelStatus === 'loading' ? <p role="status">{t('loadingModels')}</p> : null}
      {modelStatus === 'error' ? <p role="status">{t('privateModelsLoadFailed')}</p> : null}
      {!isLocalChat && modelStatus === 'ready' && !routes.length ? (
        <p>{t('privateModelsUnconfigured')}</p>
      ) : null}
      {!isLocalChat && modelStatus === 'ready' ? (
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
    </div>
  )
}

export function DeviceApiForm({
  initialProvider,
  onConnected,
  sharedProfile,
}: {
  initialProvider?: DeviceProvider
  onConnected?: () => void
  sharedProfile?: SharedDeviceApi
} = {}) {
  const guided = initialProvider !== undefined
  const tr = useTranslate()
  const chinese = useSettings((state) => state.locale === 'zh-CN')
  const profiles = useProviders((state) => state.deviceProfiles)
  const t = (zh: string, en: string) => (chinese ? zh : en)
  const [selected, setSelected] = useState(guided ? '' : (profiles[0]?.id ?? ''))
  const saved = profiles.find((profile) => profile.id === selected)
  const [provider, setProvider] = useState<DeviceProvider>(
    initialProvider ?? saved?.provider ?? 'deepseek'
  )
  const preset = provider === 'custom' ? undefined : deviceApiPresets[provider]
  const [mode, setMode] = useState<DeviceMode>(sharedProfile?.mode ?? saved?.mode ?? 'openai')
  const [label, setLabel] = useState(sharedProfile?.label ?? saved?.label ?? '')
  const [model, setModel] = useState(sharedProfile?.model ?? saved?.model ?? preset?.model ?? '')
  const [endpoint, setEndpoint] = useState(sharedProfile?.endpoint ?? saved?.endpoint ?? '')
  const [viaSite, setViaSite] = useState(saved?.viaSite ?? false)
  const [key, setKey] = useState('')
  const [images, setImages] = useState(
    sharedProfile?.images ?? saved?.images ?? (guided ? (preset?.images ?? false) : false)
  )
  const [shareLink, setShareLink] = useState<{ id: string; url: string }>()
  const [models, setModels] = useState<DeviceModel[]>([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)
  const advanced = useRef<HTMLDetailsElement>(null)
  useEffect(() => () => controllerRef.current?.abort(), [])

  const clearCatalog = () => {
    setModels([])
    setNotice('')
  }
  const selectProfile = (id: string) => {
    const profile = profiles.find((entry) => entry.id === id)
    setSelected(id)
    setShareLink(undefined)
    setProvider(profile?.provider ?? 'deepseek')
    setMode(profile?.mode ?? 'openai')
    setLabel(profile?.label ?? '')
    setModel(profile?.model ?? deviceApiPresets.deepseek.model)
    setEndpoint(profile?.endpoint ?? '')
    setViaSite(profile?.viaSite ?? false)
    setImages(profile?.images ?? false)
    setKey('')
    clearCatalog()
  }

  const readConnection = (): DeviceConnection | undefined => {
    const address = provider === 'custom' ? compatibleEndpoint(endpoint, mode) : undefined
    if (provider === 'custom' && !address) {
      setNotice(t('请输入有效的 HTTPS API 地址。', 'Enter a valid HTTPS API URL.'))
      return
    }
    const sameBase =
      provider !== 'custom' ||
      deviceEndpoint(saved?.endpoint ?? '', 'models') === deviceEndpoint(address ?? '', 'models')
    const apiKey =
      key.trim().replace(/^Bearer\s+/i, '') ||
      (saved?.provider === provider && sameBase ? saved.key : '')
    if (!/^[!-~]{1,512}$/.test(apiKey)) {
      setNotice(t('请填写服务商发给你的 API Key。', 'Enter the API key issued by your provider.'))
      return
    }
    return {
      provider,
      key: apiKey,
      endpoint: address,
      viaSite: !isLocalChat && provider === 'custom' && viaSite,
      mode: provider === 'custom' ? mode : undefined,
    }
  }

  const connectionError = (cause: unknown, reading: boolean) => {
    if (cause instanceof ApiError) {
      if (cause.status === 401) {
        return t('API Key 无效或已过期。', 'The API key is invalid or expired.')
      }
      if (cause.status === 403) {
        return t(
          '访问被拒绝，请检查服务商权限或站点转发白名单。',
          'Access denied. Check the provider permissions or site relay allowlist.'
        )
      }
      if (
        cause.status === 402 ||
        /insufficient[_ ](?:balance|quota)|billing[_ ]hard[_ ]limit/i.test(cause.message)
      ) {
        return t('API 余额或配额不足。', 'The API balance or quota is insufficient.')
      }
      if (cause.status === 429) {
        return t('服务商限流，请稍后重试。', 'The provider is rate limiting. Try again later.')
      }
      if (cause.kind === 'network') {
        return t(
          '无法连接，请检查地址、网络或中转站的跨域设置。',
          'Check the API address, network and the relay’s cross-origin settings.'
        )
      }
      if (cause.status === 404 && !reading) {
        return t(
          '模型或接口不存在，请核对接口模式、地址和模型 ID。',
          'Check the API format, URL and model ID.'
        )
      }
    }
    return reading
      ? t(
          '未能读取模型目录。请检查地址，或在高级选项中手动填写模型 ID。',
          'Could not load models. Check the URL or enter a model ID in Advanced options.'
        )
      : t(
          '测试未通过，请检查接口模式和服务商配置。',
          'The test failed. Check the API format and provider settings.'
        )
  }

  const connect = async (action: 'save' | 'discover' | 'test') => {
    if (controllerRef.current) {
      return
    }
    setShareLink(undefined)
    const connection = readConnection()
    if (!connection) {
      return
    }
    const controller = new AbortController()
    controllerRef.current = controller
    const timeout = setTimeout(
      () => controller.abort(new DOMException('Timed out', 'TimeoutError')),
      guided ? 30000 : 15000
    )
    setBusy(true)
    let modelId = model.trim()
    let reading = action === 'discover' || !modelId
    try {
      if (reading) {
        setNotice(t('正在读取模型列表…', 'Reading the model catalog…'))
        const catalog = await loadDeviceModels(connection, controller.signal)
        controller.signal.throwIfAborted()
        setModels(catalog)
        if (!catalog.length) {
          if (advanced.current) {
            advanced.current.open = true
          }
          setNotice(
            t(
              '接口没有返回模型。可在高级选项中输入服务商提供的模型 ID。',
              'The API returned no models. Enter a model ID in Advanced options.'
            )
          )
          return
        }
        modelId = catalog.find(({ id }) => id === modelId)?.id ?? catalog[0].id
        setModel(modelId)
        if (action === 'discover') {
          setNotice(
            t(
              `已读取 ${catalog.length} 个模型，已选中 ${modelId}。`,
              `Found ${catalog.length} models and selected ${modelId}.`
            )
          )
          return
        }
      }
      if (
        !deviceModelPattern.test(modelId) ||
        (provider === 'gemini' && !/^[A-Za-z0-9._-]+$/.test(modelId))
      ) {
        if (advanced.current) {
          advanced.current.open = true
        }
        setNotice(t('请核对服务商提供的模型 ID。', 'Check the model ID supplied by your provider.'))
        return
      }
      const profile = {
        ...connection,
        id: saved?.id ?? deviceRoutePrefix + createId(),
        label: label.trim() || modelId,
        model: modelId,
        images,
      }
      if (action === 'test' || guided) {
        reading = false
        setNotice(t('正在测试连接…', 'Testing connection…'))
        await testDeviceConnection(profile, controller.signal)
        controller.signal.throwIfAborted()
        if (action === 'test') {
          setNotice(t('API 已响应，当前模型可用。', 'The API responded. This model is available.'))
          return
        }
      }
      const next = saved
        ? profiles.map((entry) => (entry.id === saved.id ? profile : entry))
        : [...profiles, profile]
      if (!saveDeviceProfiles(next, profile.id)) {
        setNotice(
          t('此设备无法保存 API 配置。', 'This device could not save the API configuration.')
        )
        return
      }
      setSelected(profile.id)
      setKey('')
      setNotice(t(`已保存并切换到 ${profile.label}。`, `Saved and switched to ${profile.label}.`))
      onConnected?.()
    } catch (cause) {
      if (controller.signal.reason?.name === 'TimeoutError') {
        setNotice(
          t(
            '连接超时，请检查网络或 API 地址。',
            'Connection timed out. Check the network or API URL.'
          )
        )
      } else if (!controller.signal.aborted) {
        if (reading && advanced.current) {
          advanced.current.open = true
        }
        setNotice(connectionError(cause, reading))
      }
    } finally {
      clearTimeout(timeout)
      controllerRef.current = null
      if (!controller.signal.aborted || controller.signal.reason?.name === 'TimeoutError') {
        setBusy(false)
      }
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void connect('save')
      }}
    >
      {guided ? null : <strong>{t('本机 API 配置', 'Device API configuration')}</strong>}
      <fieldset className="device-api-fields" disabled={busy}>
        {!guided && profiles.length ? (
          <label>
            {t('已保存的配置', 'Saved configurations')}
            <select value={selected} onChange={(event) => selectProfile(event.currentTarget.value)}>
              <option value="">{t('添加新配置', 'Add a configuration')}</option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!guided || (initialProvider === 'custom' && !sharedProfile) ? (
          <label>
            {t('API 服务商', 'API provider')}
            <select
              value={provider}
              onChange={(event) => {
                const next = event.currentTarget.value as DeviceProvider
                setProvider(next)
                setModel(next === 'custom' ? '' : deviceApiPresets[next].model)
                setImages(next !== 'custom' && deviceApiPresets[next].images)
                setKey('')
                clearCatalog()
              }}
            >
              <option value="custom">{t('自定义中转', 'Custom relay')}</option>
              {Object.entries(deviceApiPresets).map(([id, preset]) => (
                <option key={id} value={id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {provider === 'custom' ? (
          <>
            <label>
              {t('API 地址', 'API URL')}
              <input
                type="url"
                readOnly={!!sharedProfile}
                autoFocus={guided && !sharedProfile}
                value={endpoint}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://example.com/v1"
                onChange={(event) => {
                  const value = event.currentTarget.value
                  if (deviceEndpoint(endpoint, 'models') !== deviceEndpoint(value, 'models')) {
                    setModel('')
                    clearCatalog()
                  }
                  setEndpoint(value)
                }}
              />
            </label>
            <label>
              {t('接口模式', 'API format')}
              <select
                value={mode}
                disabled={!!sharedProfile}
                onChange={(event) => {
                  setMode(event.currentTarget.value as DeviceMode)
                  setModel('')
                  clearCatalog()
                }}
              >
                <option value="openai">OpenAI · Chat Completions</option>
                <option value="responses">OpenAI · Responses</option>
              </select>
            </label>
          </>
        ) : null}
        <label>
          {guided ? t('服务商给你的密钥（API Key）', 'API key from your provider') : 'API Key'}
          <input
            type="password"
            autoFocus={guided && (provider !== 'custom' || !!sharedProfile)}
            value={key}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={
              saved?.provider === provider
                ? t('留空保留原密钥', 'Leave blank to keep the saved key')
                : ''
            }
            onChange={(event) => {
              if (models.length) {
                setModel('')
              }
              setKey(event.currentTarget.value)
              clearCatalog()
            }}
          />
        </label>
        {models.length ? (
          <label>
            {t('模型', 'Model')}
            <select
              value={models.some(({ id }) => id === model) ? model : ''}
              onChange={(event) => setModel(event.currentTarget.value)}
            >
              <option value="" disabled>
                {t('选择模型', 'Choose a model')}
              </option>
              {models.map(({ id, label: name }) => (
                <option key={id} value={id}>
                  {name === id ? id : `${name} · ${id}`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            {model
              ? t(`当前模型 · ${model}`, `Selected model · ${model}`)
              : t(
                  '连接时会读取模型目录并自动选择。',
                  'Connecting will load models and choose one for you.'
                )}
          </p>
        )}
        <div className="provider-settings-row">
          <Button size="m" type="submit">
            {guided
              ? t('测试并开始聊天', 'Test and start chatting')
              : t('连接并使用', 'Connect and use')}
          </Button>
          {saved && !guided ? (
            <Button
              size="m"
              variant="outlined"
              onClick={async () => {
                const url = createDeviceApiLink(saved)
                if (!url) {
                  setShareLink(undefined)
                  setNotice(tr('sharedModelCannotShare'))
                  return
                }
                if (await copyText(url)) {
                  setShareLink(undefined)
                  setNotice(tr('sharedModelCopied'))
                } else {
                  setShareLink({ id: saved.id, url })
                  setNotice(tr('sharedModelCopyManually'))
                }
              }}
            >
              {tr('sharedModelCopy')}
            </Button>
          ) : null}
          {!guided || provider === 'custom' ? (
            <Button
              size="m"
              variant="outlined"
              type="button"
              onClick={() => void connect('discover')}
            >
              {t('读取模型列表', 'Load models')}
            </Button>
          ) : null}
        </div>
        {shareLink && shareLink.id === saved?.id ? (
          <label>
            {tr('sharedModelCopy')}
            <input
              readOnly
              value={shareLink.url}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        ) : null}
        <details className="device-api-advanced" ref={advanced}>
          <summary>{t('高级选项', 'Advanced options')}</summary>
          <label>
            {t('手动填写模型 ID', 'Enter a model ID')}
            <input
              value={model}
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setModel(event.currentTarget.value)}
            />
          </label>
          <label>
            {t('配置名称', 'Display name')}
            <input
              value={label}
              maxLength={60}
              onChange={(event) => setLabel(event.currentTarget.value)}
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
          {provider === 'custom' && !isLocalChat ? (
            <label className="provider-check">
              <input
                type="checkbox"
                checked={viaSite}
                onChange={(event) => {
                  setViaSite(event.currentTarget.checked)
                  clearCatalog()
                }}
              />
              {t(
                '经站点转发（需域名白名单）',
                'Forward through this site (domain must be allowlisted)'
              )}
            </label>
          ) : null}
          <div className="provider-settings-row">
            {guided && provider !== 'custom' ? (
              <Button
                size="m"
                type="button"
                variant="outlined"
                onClick={() => void connect('discover')}
              >
                {t('读取模型列表', 'Load models')}
              </Button>
            ) : !guided ? (
              <Button
                size="m"
                type="button"
                variant="outlined"
                onClick={() => void connect('test')}
              >
                {t('测试对话', 'Test chat')}
              </Button>
            ) : null}
            {saved ? (
              <Button
                size="m"
                type="button"
                variant="outlined"
                onClick={() => {
                  if (
                    !saveDeviceProfiles(
                      profiles.filter(({ id }) => id !== saved.id),
                      useProviders.getState().routeId
                    )
                  ) {
                    setNotice(
                      t('此设备无法移除此配置。', 'This device could not remove the configuration.')
                    )
                    return
                  }
                  selectProfile('')
                  setNotice(t('已移除此配置。', 'Configuration removed.'))
                }}
              >
                {t('移除此配置', 'Remove configuration')}
              </Button>
            ) : null}
          </div>
          <p>
            {t(
              '密钥保存在此设备。测试对话会发送一条短消息。',
              'The key is saved on this device. A chat test sends a short message.'
            )}
          </p>
        </details>
      </fieldset>
      {notice ? <p role="status">{notice}</p> : null}
    </form>
  )
}
