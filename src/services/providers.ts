import { appUrl, isLocalChat } from '../app/basePath.js'
import { create } from 'zustand'
import { request } from './api/client.js'
import { deviceApiPresets, deviceRoutePrefix, type DeviceApi } from './deviceApi.js'

export type ModelRoute = {
  id: string
  label: string
  model: string
  thinking: boolean
  search: boolean
  searchMode?: 'native' | 'shared' | null
  images: boolean
  assistedImages?: boolean
  pdf: boolean
  fallback: boolean
  provider?: string | null
  video?: boolean
  readLinks?: boolean
  codeExecution?: boolean
}

export type NativeTools = { readLinks: boolean; codeExecution: boolean }
type ProviderPreset = {
  id: string
  label: string
  keyEnv: string
  modelEnv: string
  model: string
  ready: boolean
}
export type CompatibleService = {
  id: string
  label: string
  keyEnv: string
  state: 'ready' | 'unconfigured' | 'invalid' | 'unavailable'
  status?: number
  models: {
    id: string
    model: string
    kind: 'chat' | 'ocr' | 'speech' | 'decision' | 'embedding' | 'moderation' | 'other'
    images?: boolean
  }[]
}
export const emptyNativeTools: NativeTools = { readLinks: false, codeExecution: false }

const TOKEN_KEY = 'ruoshui-chat:gateway-token'
const settingsPrefix = isLocalChat ? 'sqrs-chat-local:' : 'ruoshui-chat:'
const ROUTE_KEY = settingsPrefix + 'route'
const FAVORITES_KEY = settingsPrefix + 'favorite-models'
const FALLBACK_KEY = settingsPrefix + 'fallback'
const DEVICE_KEY = settingsPrefix + 'device-api'
const DEVICE_PROFILES_KEY = settingsPrefix + 'device-profiles'
const load = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const save = (key: string, value: string) => {
  try {
    value ? localStorage.setItem(key, value) : localStorage.removeItem(key)
  } catch {
    // Settings remain available for the current page.
  }
}

const readProfiles = (): DeviceApi[] => {
  try {
    const profiles: unknown = JSON.parse(load(DEVICE_PROFILES_KEY) ?? 'null')
    if (Array.isArray(profiles)) {
      return profiles.filter(
        (api): api is DeviceApi =>
          api &&
          typeof api.id === 'string' &&
          api.id.startsWith(deviceRoutePrefix) &&
          (api.provider === 'custom' || Object.hasOwn(deviceApiPresets, api.provider)) &&
          typeof api.label === 'string' &&
          typeof api.model === 'string' &&
          typeof api.key === 'string'
      )
    }
    const legacy = JSON.parse(load(DEVICE_KEY) ?? 'null') as DeviceApi | null
    if (
      legacy &&
      Object.hasOwn(deviceApiPresets, legacy.provider) &&
      typeof legacy.model === 'string' &&
      typeof legacy.key === 'string'
    ) {
      const id = deviceRoutePrefix + 'legacy'
      return [{ ...legacy, id, label: legacy.model }]
    }
  } catch {
    // An unreadable settings record is ignored.
  }
  return []
}

const readFavorites = (): string[] => {
  try {
    const ids: unknown = JSON.parse(load(FAVORITES_KEY) ?? '[]')
    return Array.isArray(ids)
      ? [...new Set(ids.filter((id): id is string => typeof id === 'string' && !!id))]
      : []
  } catch {
    return []
  }
}

const deviceRoute = (api: DeviceApi, sharedSearch: boolean): ModelRoute => ({
  id: api.id,
  model: api.model,
  label: `本机 · ${api.label}`,
  thinking: api.provider === 'deepseek',
  search: sharedSearch,
  searchMode: sharedSearch ? 'shared' : null,
  images: api.provider !== 'deepseek' && api.images,
  pdf: false,
  fallback: false,
  provider: api.provider,
})

const savedDevices = __PRIVATE_CHAT__ ? readProfiles() : []
const savedRoute = load(ROUTE_KEY) ?? ''

export const useProviders = create(() => ({
  token: __PRIVATE_CHAT__ ? '' : (load(TOKEN_KEY) ?? ''),
  modelStatus: 'loading' as 'loading' | 'ready' | 'error',
  routeId: savedRoute === 'device-api' ? (savedDevices[0]?.id ?? '') : savedRoute,
  fallback: load(FALLBACK_KEY) === 'true',
  favoriteRoutes: readFavorites(),
  routes: savedDevices.map((api) => deviceRoute(api, false)),
  deviceProfiles: savedDevices,
  presets: [] as ProviderPreset[],
  services: [] as CompatibleService[],
  sharedSearch: false,
  nativeTools: {} as Record<string, NativeTools>,
}))

export const hasDeviceApi = (routeId = useProviders.getState().routeId) =>
  useProviders.getState().deviceProfiles.some(({ id, key }) => id === routeId && key.trim())

export const selectRoute = (routeId: string) => {
  save(ROUTE_KEY, routeId)
  useProviders.setState({ routeId })
}

export const toggleFavoriteRoute = (id: string) => {
  const { favoriteRoutes, routes } = useProviders.getState()
  if (!routes.some((route) => route.id === id)) {
    return
  }
  const next = favoriteRoutes.includes(id)
    ? favoriteRoutes.filter((favorite) => favorite !== id)
    : [...favoriteRoutes, id]
  save(FAVORITES_KEY, JSON.stringify(next))
  useProviders.setState({ favoriteRoutes: next })
}

export const saveDeviceProfiles = (profiles: DeviceApi[], selected: string) => {
  try {
    localStorage.setItem(DEVICE_PROFILES_KEY, JSON.stringify(profiles))
  } catch {
    return false
  }
  save(DEVICE_KEY, '')
  const favoriteRoutes = useProviders
    .getState()
    .favoriteRoutes.filter(
      (id) => !id.startsWith(deviceRoutePrefix) || profiles.some((profile) => profile.id === id)
    )
  save(FAVORITES_KEY, JSON.stringify(favoriteRoutes))
  useProviders.setState((state) => ({
    favoriteRoutes,
    deviceProfiles: profiles,
    routes: [
      ...state.routes.filter(({ id }) => !id.startsWith(deviceRoutePrefix)),
      ...profiles.map((api) => deviceRoute(api, state.sharedSearch)),
    ],
  }))
  const state = useProviders.getState()
  selectRoute(
    state.routes.some(({ id }) => id === selected) ? selected : (state.routes[0]?.id ?? '')
  )
  return true
}

export const setFallback = (fallback: boolean) => {
  save(FALLBACK_KEY, String(fallback))
  useProviders.setState({ fallback })
}

export const setNativeTool = (routeId: string, tool: keyof NativeTools, enabled: boolean) =>
  useProviders.setState((state) => ({
    nativeTools: {
      ...state.nativeTools,
      [routeId]: { ...(state.nativeTools[routeId] ?? emptyNativeTools), [tool]: enabled },
    },
  }))

export async function loadRoutes(
  token: string,
  signal?: AbortSignal,
  refresh = false
): Promise<ModelRoute[]> {
  const response = await request(appUrl(refresh ? 'api/catalog?refresh=1' : 'api/catalog'), {
    headers: __PRIVATE_CHAT__ ? undefined : { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal,
  })
  const data = (await response.json()) as {
    routes: ModelRoute[]
    presets?: ProviderPreset[]
    services?: CompatibleService[]
    sharedSearch?: boolean
  }
  if (!Array.isArray(data.routes)) {
    throw new Error('Invalid model catalog')
  }
  if (__PRIVATE_CHAT__) {
    useProviders.setState({
      presets: data.presets ?? [],
      services: data.services ?? [],
      sharedSearch: data.sharedSearch === true,
    })
  }
  return data.routes
}

export const setGateway = (token: string, routes: ModelRoute[]) => {
  save(TOKEN_KEY, token)
  useProviders.setState({ token, routes })
  const current = useProviders.getState().routeId
  if (!routes.some((route) => route.id === current)) {
    selectRoute('')
  }
}

export const refreshGateway = async (refresh = false) => {
  if (isLocalChat) {
    const { routeId, routes } = useProviders.getState()
    selectRoute(routes.some(({ id }) => id === routeId) ? routeId : (routes[0]?.id ?? ''))
    useProviders.setState({ modelStatus: 'ready' })
    return
  }
  if (__PRIVATE_CHAT__) {
    useProviders.setState({ modelStatus: 'loading' })
    try {
      const routes = (await loadRoutes('', AbortSignal.timeout(35000), refresh)).filter(
        ({ id }) => id !== 'device-api' && !id.startsWith(deviceRoutePrefix)
      )
      const { deviceProfiles, sharedSearch } = useProviders.getState()
      routes.push(...deviceProfiles.map((api) => deviceRoute(api, sharedSearch)))
      const current = useProviders.getState().routeId
      selectRoute(routes.find(({ id }) => id === current)?.id ?? routes[0]?.id ?? '')
      useProviders.setState({ routes, modelStatus: 'ready' })
    } catch {
      useProviders.setState({ modelStatus: 'error' })
    }
    return
  }
  const { token } = useProviders.getState()
  if (!token) {
    return
  }
  try {
    const routes = await loadRoutes(token)
    if (token === useProviders.getState().token) {
      setGateway(token, routes)
    }
  } catch {
    // Keep prior selection until configuration can be refreshed or edited.
  }
}
