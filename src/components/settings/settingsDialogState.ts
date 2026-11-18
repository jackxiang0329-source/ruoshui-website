import { isLocalChat } from '../../app/basePath.js'
import { create } from 'zustand'
import { useSettings } from '../../services/settings.js'
import { hasDeviceApi, useProviders } from '../../services/providers.js'

/** 设置弹窗的分组：通用设置 / 数据管理 */
export type SettingsSection = 'overview' | 'general' | 'models' | 'data' | 'account' | 'about'

/** 设置弹窗：侧边栏底部、没有 API Key 时的操作与 401 提示都可以打开；section 为打开时选中的分组 */
export const useSettingsDialog = create(() => ({
  open: false,
  section: 'general' as SettingsSection,
}))

export const openSettings = (section: SettingsSection) =>
  useSettingsDialog.setState({ open: true, section })

export const closeSettings = () => useSettingsDialog.setState({ open: false })

export const ensureApiKey = () => {
  const { token, routeId, routes } = useProviders.getState()
  const ready = isLocalChat
    ? hasDeviceApi(routeId)
    : __PRIVATE_CHAT__
      ? routes.some(({ id }) => id === routeId)
      : routeId
        ? token
        : useSettings.getState().apiKey
  if (ready) {
    return true
  }
  openSettings('models')
  return false
}
