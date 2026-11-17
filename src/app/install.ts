import { create } from 'zustand'
import { appBasePath, appUrl } from './basePath.js'

type InstallPrompt = Event & { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const useInstallApp = create<{
  installed: boolean
  install: (() => Promise<void>) | null
}>(() => ({ installed: false, install: null }))

export const bindInstallApp = () => {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  useInstallApp.setState({ installed: standalone })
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
