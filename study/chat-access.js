try {
  localStorage.removeItem('chat-demo:api-key')
  localStorage.removeItem('ruoshui-chat:gateway-token')
} catch {
  // Site storage can be disabled in the browser.
}
if ('serviceWorker' in navigator && location.pathname.startsWith('/chat/')) {
  void navigator.serviceWorker.register('/chat/sw.js', { scope: '/chat/' }).catch(() => {})
}
