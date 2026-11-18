import { isLocalChat } from '../../app/basePath.js'
import { create } from 'zustand'

const key = 'ruoshui-chat:cloud-history'
const enabledAtStartup = () => {
  try {
    return __PRIVATE_CHAT__ && !isLocalChat && localStorage.getItem(key) === 'on'
  } catch {
    return false
  }
}

export const useCloudHistory = create(() => ({
  enabled: enabledAtStartup(),
  syncing: false,
  syncedAt: 0,
  error: '',
  conflicts: 0,
}))

export function setCloudHistoryEnabled(enabled: boolean) {
  if (isLocalChat) {
    return
  }
  try {
    if (enabled) {
      localStorage.setItem(key, 'on')
    } else {
      localStorage.removeItem(key)
    }
  } catch {
    // The setting still applies in the current browser tab.
  }
  useCloudHistory.setState({ enabled, error: '', conflicts: 0 })
}

export function refreshCloudHistorySetting(event: StorageEvent) {
  if (event.key === key || event.key === null) {
    useCloudHistory.setState({ enabled: enabledAtStartup(), error: '' })
  }
}
