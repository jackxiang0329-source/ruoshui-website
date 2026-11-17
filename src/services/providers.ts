import { appUrl } from '../app/basePath.js'
import { create } from 'zustand'
import { request } from './api/client.js'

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
const ROUTE_KEY = 'ruoshui-chat:route'
const FALLBACK_KEY = 'ruoshui-chat:fallback'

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

export const useProviders = create(() => ({
  token: __PRIVATE_CHAT__ ? '' : (load(TOKEN_KEY) ?? ''),
  modelStatus: 'loading' as 'loading' | 'ready' | 'error',
  routeId: load(ROUTE_KEY) ?? '',
  fallback: load(FALLBACK_KEY) === 'true',
  routes: [] as ModelRoute[],
  presets: [] as ProviderPreset[],
  services: [] as CompatibleService[],
  sharedSearch: false,
  nativeTools: {} as Record<string, NativeTools>,
}))

export const selectRoute = (routeId: string) => {
  save(ROUTE_KEY, routeId)
  useProviders.setState({ routeId })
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
  if (__PRIVATE_CHAT__) {
    useProviders.setState({ modelStatus: 'loading' })
    try {
      const routes = await loadRoutes('', AbortSignal.timeout(35000), refresh)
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
