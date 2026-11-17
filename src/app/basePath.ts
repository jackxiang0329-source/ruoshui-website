export const browserChatPath = '/chat-browser/'
export const appBasePath =
  __PRIVATE_CHAT__ &&
  typeof location !== 'undefined' &&
  location.pathname.startsWith(browserChatPath)
    ? browserChatPath
    : __APP_BASE_PATH__
export const appUrl = (path: string) => `${appBasePath}${path}`
