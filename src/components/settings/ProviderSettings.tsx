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
  deviceModelPattern,
  deviceRoutePrefix,
  type DeviceProvider,
} from '../../services/deviceApi.js'
import { createId } from '../../utils/id.js'
import { useSettings } from '../../services/settings.js'
import { ApiError } from '../../services/api/client.js'
import { testDeviceConnection } from '../../services/api/gateway.js'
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

function DeviceApiForm() {
  const chinese = useSettings((state) => state.locale === 'zh-CN')
  const profiles = useProviders((state) => state.deviceProfiles)
  const t = (zh: string, en: string) => (chinese ? zh : en)
  const [selected, setSelected] = useState(profiles[0]?.id ?? '')
  const saved = profiles.find((profile) => profile.id === selected)
  const [provider, setProvider] = useState<DeviceProvider>(saved?.provider ?? 'deepseek')
  const [label, setLabel] = useState(saved?.label ?? '')
  const [model, setModel] = useState(saved?.model ?? deviceApiPresets.deepseek.model)
  const [endpoint, setEndpoint] = useState(saved?.endpoint ?? '')
  const [viaSite, setViaSite] = useState(saved?.viaSite ?? false)
  const [key, setKey] = useState('')
  const [images, setImages] = useState(saved?.images ?? false)
  const [notice, setNotice] = useState('')
  const selectProfile = (id: string) => {
    const profile = profiles.find((entry) => entry.id === id)
    setSelected(id)
    setProvider(profile?.provider ?? 'deepseek')
    setLabel(profile?.label ?? '')
    setModel(profile?.model ?? deviceApiPresets.deepseek.model)
    setEndpoint(profile?.endpoint ?? '')
    setViaSite(profile?.viaSite ?? false)
    setImages(profile?.images ?? false)
    setKey('')
    setNotice('')
  }
  const [testing, setTesting] = useState(false)
  const testController = useRef<AbortController | null>(null)
  useEffect(() => () => testController.current?.abort(), [])
  const readForm = () => {
    const url = provider === 'custom' ? compatibleEndpoint(endpoint) : undefined
    if (provider === 'custom' && !url) {
      setNotice(t('请输入有效的 HTTPS 中转地址。', 'Enter a valid HTTPS relay endpoint.'))
      return undefined
    }
    const apiKey =
      key.trim() || (saved?.provider === provider && saved?.endpoint === url ? saved.key : '')
    const modelId = model.trim()
    if (
      !deviceModelPattern.test(modelId) ||
      (provider === 'gemini' && !/^[A-Za-z0-9._-]+$/.test(modelId)) ||
      !/^[!-~]{1,512}$/.test(apiKey)
    ) {
      setNotice(
        t(
          '请检查模型 ID 和 API Key。更换服务商或地址后需要重新填写密钥。',
          'Check the model ID and API key. A new provider or endpoint requires a key.'
        )
      )
      return undefined
    }
    return {
      id: saved?.id ?? deviceRoutePrefix + createId(),
      label: label.trim() || modelId,
      provider,
      model: modelId,
      key: apiKey,
      images,
      endpoint: url,
      viaSite: !isLocalChat && provider === 'custom' && viaSite,
    }
  }
  const testConnection = async () => {
    const profile = readForm()
    if (!profile || testController.current) {
      return
    }
    const controller = new AbortController()
    testController.current = controller
    const timer = setTimeout(
      () => controller.abort(new DOMException('Timed out', 'TimeoutError')),
      15000
    )
    setTesting(true)
    setNotice(t('正在测试连接…', 'Testing connection…'))
    try {
      await testDeviceConnection(profile, controller.signal)
      setNotice(t('API 已响应，当前模型可用。', 'The API responded. This model is available.'))
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined
      const message = error instanceof ApiError ? error.message : ''
      if (controller.signal.reason?.name === 'TimeoutError') {
        setNotice(
          t(
            '连接超时，请检查网络或 API 地址。',
            'Connection timed out. Check the network or API URL.'
          )
        )
      } else if (controller.signal.aborted) {
        return
      } else if (
        status === 402 ||
        /insufficient[_ ](?:balance|quota)|billing[_ ]hard[_ ]limit/i.test(message)
      ) {
        setNotice(t('API 余额或配额不足。', 'The API balance or quota is insufficient.'))
      } else if (status === 401) {
        setNotice(t('API 密钥无效或过期。', 'The API key is invalid or expired.'))
      } else if (status === 403) {
        setNotice(
          t(
            '访问被拒绝，请检查模型权限或站点转发白名单。',
            'Access denied. Check model permissions or the site relay allowlist.'
          )
        )
      } else if (
        status === 404 ||
        /model[_ ]not[_ ]found|unknown model|invalid model/i.test(message)
      ) {
        setNotice(
          t(
            '模型或 API 路径不存在，请检查模型 ID 和地址。',
            'Model or API path not found. Check the model ID and URL.'
          )
        )
      } else if (status === 429) {
        setNotice(
          t('服务商限流，请稍后手动重试。', 'The provider is rate limiting. Retry when ready.')
        )
      } else if (error instanceof ApiError && error.kind === 'network') {
        setNotice(
          t(
            '无法连接，请检查网络、地址和跨域配置。',
            'Could not connect. Check the network, URL and cross-origin settings.'
          )
        )
      } else {
        setNotice(
          t(
            'API 测试失败，请检查服务商的配置和状态。',
            'The API test failed. Check the provider configuration and status.'
          )
        )
      }
    } finally {
      clearTimeout(timer)
      testController.current = null
      setTesting(false)
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (testing) {
          return
        }
        const profile = readForm()
        if (!profile) {
          return
        }
        const { id } = profile
        const next = saved
          ? profiles.map((entry) => (entry.id === id ? profile : entry))
          : [...profiles, profile]
        if (!saveDeviceProfiles(next, id)) {
          setNotice(
            t('浏览器无法保存本机配置。', 'This browser could not save the device configuration.')
          )
          return
        }
        setSelected(id)
        setLabel(profile.label)
        setKey('')
        setNotice(t('已保存并切换到此模型。', 'Saved and switched to this model.'))
      }}
    >
      <strong>{t('本机 API 配置', 'Device API configuration')}</strong>
      <p>
        {t(
          '可保存多套官方接口和中转配置，保存后在对话顶部切换。密钥保存在此设备。经站点转发时，问题和已授权的附件会发给所选服务商。',
          'Save multiple official or relay connections, then switch models in the chat header. Keys are stored on this device. When relaying through the site, prompts and authorized attachments are sent to the chosen provider.'
        )}
      </p>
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
      <label>
        {t('配置名称', 'Display name')}
        <input
          value={label}
          maxLength={60}
          placeholder={t('可选，默认显示模型 ID', 'Optional, defaults to model ID')}
          onChange={(event) => setLabel(event.currentTarget.value)}
        />
      </label>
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
            setNotice('')
          }}
        >
          <option value="custom">
            {t('自定义中转 · OpenAI 兼容', 'Custom relay · OpenAI compatible')}
          </option>
          {Object.entries(deviceApiPresets).map(([id, preset]) => (
            <option key={id} value={id}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
      {provider === 'custom' ? (
        <>
          <label>
            {t('API 地址', 'API URL')}
            <input
              type="url"
              value={endpoint}
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://example.com/v1"
              onChange={(event) => setEndpoint(event.currentTarget.value)}
            />
          </label>
          {!isLocalChat ? (
            <label className="provider-check">
              <input
                type="checkbox"
                checked={viaSite}
                onChange={(event) => setViaSite(event.currentTarget.checked)}
              />
              {t(
                '经站点转发（域名需加入站点白名单）',
                'Forward through this site (domain must be allowlisted)'
              )}
            </label>
          ) : null}
          <p>
            {t(
              '可填写 API 基础地址或完整 chat/completions 地址。浏览器直连需要中转服务允许跨域。',
              'Enter the API base URL or full chat/completions URL. Direct use requires the relay to allow cross-origin requests.'
            )}
          </p>
        </>
      ) : null}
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
        <Button size="m" type="submit" disabled={testing}>
          {t('保存并使用', 'Save and use')}
        </Button>
        <Button
          size="m"
          variant="outlined"
          disabled={testing}
          onClick={() => void testConnection()}
        >
          {t('测试连接', 'Test connection')}
        </Button>
        <p>
          {t(
            '测试只发送一条短消息，可能消耗少量 API 额度。测试时不会发送草稿或附件。',
            'This sends one short message and may use a small API allowance. Drafts and attachments are excluded.'
          )}
        </p>
        {saved ? (
          <Button
            size="m"
            variant="outlined"
            onClick={() => {
              if (
                !saveDeviceProfiles(
                  profiles.filter(({ id }) => id !== saved.id),
                  useProviders.getState().routeId
                )
              ) {
                setNotice(
                  t('浏览器无法移除此配置。', 'This browser could not remove the configuration.')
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
      {notice ? <p role="status">{notice}</p> : null}
    </form>
  )
}
