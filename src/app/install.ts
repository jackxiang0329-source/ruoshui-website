import { create } from 'zustand'
import { appBasePath, appUrl, browserChatPath } from './basePath.js'

type InstallPrompt = Event & { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const useInstallApp = create<{
  installed: boolean
  install: (() => Promise<void>) | null
}>(() => ({ installed: false, install: null }))

export const isAndroidShell = () => /\bSQRSAndroid\//.test(navigator.userAgent)

export const isStandaloneApp = () =>
  isAndroidShell() ||
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export const bindInstallApp = () => {
  if (appBasePath === browserChatPath) {
    return
  }
  useInstallApp.setState({ installed: isStandaloneApp() })
  window.addEventListener('beforeinstallprompt', (raw) => {
    raw.preventDefault()
    const event = raw as InstallPrompt
    useInstallApp.setState({
      install: async () => {
        useInstallApp.setState({ install: null })
        await event.prompt().catch(() => {})
      },
    })
  })
  window.addEventListener('appinstalled', () =>
    useInstallApp.setState({ installed: true, install: null })
  )
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener(
      'load',
      () => {
        void navigator.serviceWorker
          .register(appUrl('sw.js'), { scope: appBasePath })
          .catch(() => {})
      },
      { once: true }
    )
  }
}
