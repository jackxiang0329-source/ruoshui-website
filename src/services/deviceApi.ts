import presets from './deviceApiPresets.json' with { type: 'json' }

export const deviceApiPresets = presets
export type DeviceProvider = keyof typeof presets | 'custom'
export type DeviceApi = {
  id: string
  label: string
  provider: DeviceProvider
  model: string
  key: string
  images: boolean
  endpoint?: string
  viaSite?: boolean
}

export const deviceRoutePrefix = 'device-api-'
export const deviceModelPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,189}$/

export function compatibleEndpoint(value: string) {
  try {
    const url = new URL(value.trim())
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.hash ||
      url.origin === location.origin
    ) {
      return undefined
    }
    const path = url.pathname.replace(/\/+$/, '')
    url.pathname = path.endsWith('/chat/completions') ? path : path + '/chat/completions'
    return url.href
  } catch {
    return undefined
  }
}
