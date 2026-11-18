import { localChatPath } from '../app/basePath.js'
import {
  compatibleEndpoint,
  deviceApiPresets,
  deviceModelPattern,
  type DeviceApi,
  type DeviceMode,
  type DeviceProvider,
} from './deviceApi.js'

export type SharedDeviceApi = Pick<DeviceApi, 'model' | 'label' | 'images'> &
  (
    | { provider: 'custom'; endpoint: string; mode: DeviceMode }
    | { provider: Exclude<DeviceProvider, 'custom'>; endpoint?: never; mode?: never }
  )

const hashPrefix = '#model='

export function readSharedDeviceApi(hash: string): SharedDeviceApi | 'invalid' | null {
  if (!hash.startsWith(hashPrefix)) {
    return null
  }
  const encoded = hash.slice(hashPrefix.length)
  if (!/^[a-zA-Z0-9_-]{1,3500}$/.test(encoded)) {
    return 'invalid'
  }
  try {
    const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
      c.charCodeAt(0)
    )
    const { version, provider, model, label, images, endpoint, mode } = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    )
    if (
      version !== 1 ||
      typeof provider !== 'string' ||
      (provider !== 'custom' && !Object.hasOwn(deviceApiPresets, provider)) ||
      typeof model !== 'string' ||
      !deviceModelPattern.test(model) ||
      (provider === 'gemini' && !/^[A-Za-z0-9._-]+$/.test(model)) ||
      typeof label !== 'string' ||
      label.length > 60 ||
      typeof images !== 'boolean'
    ) {
      return 'invalid'
    }
    if (provider !== 'custom') {
      return { provider: provider as keyof typeof deviceApiPresets, model, label, images }
    }
    if (
      (mode !== 'openai' && mode !== 'responses') ||
      typeof endpoint !== 'string' ||
      endpoint.length > 1000
    ) {
      return 'invalid'
    }
    const address = compatibleEndpoint(endpoint, mode)
    if (!address || new URL(address).search) {
      return 'invalid'
    }
    return { provider, model, label, images, endpoint: address, mode }
  } catch {
    return 'invalid'
  }
}

export function createDeviceApiLink(profile: DeviceApi) {
  const { provider, model, label, images, endpoint, mode, key } = profile
  const payload = {
    version: 1,
    provider,
    model,
    label: label.slice(0, 60),
    images,
    ...(provider === 'custom' ? { endpoint, mode: mode ?? 'openai' } : {}),
  }
  const json = JSON.stringify(payload)
  if (key.length >= 8 && (json.includes(key) || endpoint?.includes(encodeURIComponent(key)))) {
    return
  }
  const raw = Array.from(new TextEncoder().encode(json), (byte) => String.fromCharCode(byte)).join(
    ''
  )
  const hash = hashPrefix + btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  if (readSharedDeviceApi(hash) === 'invalid') {
    return
  }
  return new URL(localChatPath + hash, location.origin).href
}
