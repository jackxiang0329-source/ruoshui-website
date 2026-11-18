import { isLocalChat } from '../../app/basePath.js'
import { useEffect, useRef, useState } from 'react'
import { saveDeviceProfiles, useProviders } from '../../services/providers.js'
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
import { useTranslate } from '../../i18n/index.js'

export function DeviceApiForm({
  initialProvider,
  onConnected,
  sharedProfile,
  profileId,
}: {
  initialProvider: DeviceProvider
  profileId?: string
  onConnected?: () => void
  sharedProfile?: SharedDeviceApi
}) {
  const guided = profileId === undefined
  const tr = useTranslate()
  const chinese = useSettings((state) => state.locale === 'zh-CN')
  const profiles = useProviders((state) => state.deviceProfiles)
  const t = (zh: string, en: string) => (chinese ? zh : en)
  const saved = profiles.find((profile) => profile.id === profileId)
  const provider = initialProvider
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
    const modelId = model.trim()
    const reading = action === 'discover' || !modelId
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
        setModel(catalog.find(({ id }) => id === modelId)?.id ?? catalog[0].id)
        setNotice(tr('modelCatalogLoaded', { count: catalog.length }))
        return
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
      setNotice(t('正在测试连接…', 'Testing connection…'))
      await testDeviceConnection(profile, controller.signal)
      controller.signal.throwIfAborted()
      if (action === 'test') {
        setNotice(t('API 已响应，当前模型可用。', 'The API responded. This model is available.'))
        return
      }
      const latest = useProviders.getState()
      const next = saved
        ? latest.deviceProfiles.map((entry) => (entry.id === saved.id ? profile : entry))
        : [...latest.deviceProfiles, profile]
      if (!saveDeviceProfiles(next, guided ? profile.id : latest.routeId)) {
        setNotice(
          t('此设备无法保存 API 配置。', 'This device could not save the API configuration.')
        )
        return
      }
      setKey('')
      setNotice(tr('modelConfigSaved'))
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
      <fieldset className="device-api-fields" disabled={busy}>
        {preset ? (
          <p>
            <a href={preset.keyUrl} target="_blank" rel="noreferrer">
              {tr('welcomeSetupGetKey')}
            </a>
          </p>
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
        ) : model ? (
          <p>{t(`当前模型 · ${model}`, `Selected model · ${model}`)}</p>
        ) : null}
        <div className="provider-settings-row">
          <Button size="m" type="submit">
            {!model.trim()
              ? t('读取模型列表', 'Load models')
              : guided
                ? t('测试并开始聊天', 'Test and start chatting')
                : tr('modelSaveChanges')}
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
          {model.trim() && !models.length && !sharedProfile ? (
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
            {saved ? (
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
                      useProviders.getState().deviceProfiles.filter(({ id }) => id !== saved.id),
                      useProviders.getState().routeId
                    )
                  ) {
                    setNotice(
                      t('此设备无法移除此配置。', 'This device could not remove the configuration.')
                    )
                    return
                  }
                  onConnected?.()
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
