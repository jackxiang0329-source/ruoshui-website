export const browserChatPath = '/chat-browser/'
export const localChatPath = '/chat/local/'
const pathname = typeof location === 'undefined' ? '' : location.pathname
export const isLocalChat = __PRIVATE_CHAT__ && pathname.startsWith(localChatPath)
export const appBasePath = isLocalChat
  ? localChatPath
  : __PRIVATE_CHAT__ && pathname.startsWith(browserChatPath)
    ? browserChatPath
    : __APP_BASE_PATH__
export const appUrl = (path: string) => `${appBasePath}${path}`
