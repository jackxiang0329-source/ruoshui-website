import { handlePrivateChat } from './chat-access.mjs'
import { handleStudy } from './study.mjs'

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    const path = url.pathname
    if (path === '/chat' || path === '/admin') {
      url.pathname += '/'
      return Response.redirect(url, 308)
    }
    if (path.startsWith('/chat/')) return handlePrivateChat(request, env, url)
    if (path === '/api/study' || path.startsWith('/api/study-admin/')) {
      return handleStudy(request, env)
    }
    return env.ASSETS.fetch(request)
  },
}
