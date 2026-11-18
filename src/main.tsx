import { appUrl, isLocalChat } from './app/basePath.js'
import { request } from './services/api/client.js'
import { bindInstallApp } from './app/install.js'
import { refreshGateway } from './services/providers.js'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.js'
import { setupTheme } from './app/theme.js'
import { ensureKatex } from './services/markdown/katex.js'
import './app/theme.css'
import './app/global.css'

if (__PRIVATE_CHAT__ && !isLocalChat) {
  try {
    localStorage.removeItem('chat-demo:api-key')
    localStorage.removeItem('ruoshui-chat:gateway-token')
  } catch {
    // Chat can run without browser preferences.
  }
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      location.reload()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void request(appUrl('api/session'), { cache: 'no-store' }).catch(() => {})
    }
  })
}

ensureKatex()
setupTheme()
bindInstallApp()
void refreshGateway()

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
