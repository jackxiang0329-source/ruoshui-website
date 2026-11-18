import { handleLocalChat, handlePrivateChat } from './chat-access.mjs'
import { handleFileTransfer } from './pdf-handoff.mjs'
import { handleStudy } from './study.mjs'

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    if (['/chat', '/chat/local', '/chat-browser', '/admin'].includes(path)) {
      url.pathname += '/'
      return Response.redirect(url, 308)
    }
    if (path.startsWith('/file-transfer/')) return handleFileTransfer(request, env, url)
    if (path.startsWith('/chat-browser/'))
      return handlePrivateChat(request, env, url, '/chat-browser/')
    if (path.startsWith('/chat/local/')) return handleLocalChat(request, env, url)
    if (path.startsWith('/chat/')) return handlePrivateChat(request, env, url)
    if (path === '/api/study' || path.startsWith('/api/study-admin/')) {
      return handleStudy(request, env)
    }
    return env.ASSETS.fetch(request)
  },
}
