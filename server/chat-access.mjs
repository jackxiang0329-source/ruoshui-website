import { handleChatTool } from './chat-tools.mjs'
import { handleChatHistory } from './chat-history.mjs'
import { handleApi } from './gateway.mjs'

const cookieName = '__Secure-sqrs-chat'
const sessionAge = 8 * 60 * 60
const encoder = new TextEncoder()
const publicFiles = new Set([
  'access.css',
  'access.js',
  'sw.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable.png',
  'apple-touch-icon.png',
])
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
}
const settingsReady = (env) =>
  typeof env.CHAT_LOGIN_TOKEN === 'string' && env.CHAT_LOGIN_TOKEN.length >= 32 && env.STUDY_DB
const json = (error, status, extraHeaders = {}) =>
  Response.json({ error: { message: error } }, { status, headers: { ...headers, ...extraHeaders } })
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const hash = async (value) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
const sessionHash = async (env, value) =>
  hex(await hash(`sqrs-chat:v1\0${env.CHAT_LOGIN_TOKEN}\0${value}`))

function redirect(location, setCookie) {
  return new Response(null, {
    status: 303,
    headers: { ...headers, Location: location, ...(setCookie ? { 'Set-Cookie': setCookie } : {}) },
  })
}

const cookie = (key, maxAge, basePath) =>
  `${cookieName}=${key}; Path=${basePath.slice(0, -1)}; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`

function localSession(request) {
  const value = request.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .find((entry) => entry.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1)
  return /^[0-9a-f]{64}$/.test(value ?? '') ? value : null
}

async function hasSession(request, env) {
  const value = localSession(request)
  if (!value || !settingsReady(env)) return false
  const session = await env.STUDY_DB.prepare(
    'SELECT 1 AS active FROM sqrs_chat_sessions WHERE session_hash = ? AND expires_at > ?'
  )
    .bind(await sessionHash(env, value), Math.floor(Date.now() / 1000))
    .first()
  return session?.active === 1
}

const chatCsp =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' data: blob: https:; frame-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; worker-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"

function chatPage(response) {
  const result = new Response(response.body, response)
  for (const [key, value] of Object.entries(headers)) result.headers.set(key, value)
  result.headers.set('Content-Security-Policy', chatCsp)
  return result
}

const isAndroidShell = (request) => /\bSQRSAndroid\//.test(request.headers.get('User-Agent') ?? '')

function loginPage(status = 200, basePath = '/chat/', android = false) {
  const notice =
    status === 401
      ? '登录口令有误，请重试。'
      : status === 503
        ? '私人对话暂不可用，请稍后重试。'
        : ''
  const feedback = notice ? `<p class="notice" role="alert">${notice}</p>` : ''
  const form =
    status === 503
      ? ''
      : `<form method="post" action="${basePath}login"><label for="token">登录口令</label><input id="token" name="token" type="password" autocomplete="current-password" required maxlength="256"><button type="submit">登录</button></form>`
  const content = android
    ? `<body class="app-access"><main>
<img class="app-access-icon" src="/chat/icon-192.png" width="72" height="72" alt="">
<h1>三千弱水</h1><p class="app-access-slogan">有问题，一起想清楚。</p>
<a class="app-access-primary" href="/chat/local/">使用自己的 API</a>
<p class="app-access-note">对话与附件保存在此设备。清除 App 数据后无法恢复。</p>
${status === 503 ? feedback : `<details${status === 401 ? ' open' : ''}><summary>使用站点口令登录</summary>${feedback}${form}</details>`}
</main></body>`
    : `<body><main><h1>三千弱水 · AI 对话</h1><p>持有本站口令的用户可以登录私人对话。</p>
${feedback}${form}
<section class="local-mode"><a href="/chat/local/">没有站点令牌？使用自己的 API</a><p>选择熟悉的服务商，填入该服务商发给你的密钥即可开始。对话和附件仅保存在你使用的浏览器或 App 内，无法云同步，删除后无法从服务器恢复。</p></section>
<nav class="access-links" aria-label="三千弱水"><a href="/android/">下载 Android APK</a><a href="/">返回书房</a></nav></main></body>`
  return new Response(
    `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff"><title>对话登录 · 三千弱水</title><link rel="icon" href="/chat/icon-192.png"><link rel="stylesheet" href="/chat/access.css"><script defer src="/chat/access.js"></script></head>
${content}</html>`,
    {
      status,
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
      },
    }
  )
}

async function readToken(request) {
  if (
    !request.body ||
    request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
  )
    return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let body = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 1024) {
      await reader.cancel()
      return ''
    }
    body += decoder.decode(value, { stream: true })
  }
  return new URLSearchParams(body + decoder.decode()).get('token') ?? ''
}

async function signIn(request, env, basePath) {
  const android = isAndroidShell(request)
  if (!settingsReady(env)) return loginPage(503, basePath, android)
  const token = await readToken(request)
  if (!token || token.length > 256) return loginPage(401, basePath, android)
  const [actual, expected] = await Promise.all([hash(token), hash(env.CHAT_LOGIN_TOKEN)])
  let mismatch = 0
  for (let i = 0; i < expected.length; i++) mismatch |= actual[i] ^ expected[i]
  if (mismatch) return loginPage(401, basePath, android)
  const key = hex(crypto.getRandomValues(new Uint8Array(32)))
  const now = Math.floor(Date.now() / 1000)
  await env.STUDY_DB.batch([
    env.STUDY_DB.prepare('DELETE FROM sqrs_chat_sessions WHERE expires_at <= ?').bind(now),
    env.STUDY_DB.prepare(
      'INSERT INTO sqrs_chat_sessions (session_hash, expires_at) VALUES (?, ?)'
    ).bind(await sessionHash(env, key), now + sessionAge),
  ])
  return redirect(basePath, cookie(key, sessionAge, basePath))
}

const localBasePath = '/chat/local/'

export async function handleLocalChat(request, env, url) {
  const path = url.pathname.slice(localBasePath.length)
  if (path === 'api/chat' || path === 'api/device-models') {
    if (request.method !== 'POST') return json('Method not allowed', 405)
    if (request.headers.get('Origin') !== url.origin) return json('Invalid request origin', 403)
    return handleApi(request, env, localBasePath, { deviceOnly: true })
  }
  if (path.startsWith('api/')) return json('本地模式无法使用此站点服务', 403)
  if (request.method !== 'GET' && request.method !== 'HEAD') return json('Method not allowed', 405)
  if (path && !publicFiles.has(path) && !path.startsWith('static/')) return json('Not found', 404)
  const asset = new URL(url)
  asset.pathname = '/chat/' + path
  const response = await env.ASSETS.fetch(new Request(asset, request))
  if (!path) return chatPage(response)
  if (path === 'manifest.webmanifest' && response.ok && request.method === 'GET') {
    const manifest = await response.json()
    return Response.json(
      { ...manifest, id: localBasePath, start_url: localBasePath, scope: localBasePath },
      { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' } }
    )
  }
  return response
}

export async function handlePrivateChat(request, env, url, basePath = '/chat/') {
  const path = url.pathname.slice(basePath.length)
  const asset = new URL(url)
  asset.pathname = '/chat/' + path
  const get = request.method === 'GET' || request.method === 'HEAD'
  const assetRequest = get && basePath !== '/chat/' ? new Request(asset, request) : request
  if (get && (publicFiles.has(path) || path.startsWith('static/')))
    return env.ASSETS.fetch(assetRequest)
  const api = path.startsWith('api/')
  try {
    if (path === 'login' || path === 'logout') {
      if (get && path === 'login') {
        if (await hasSession(request, env)) return redirect(basePath)
        return loginPage(settingsReady(env) ? 200 : 503, basePath, isAndroidShell(request))
      }
      if (request.method !== 'POST') return json('Method not allowed', 405)
      if (request.headers.get('Origin') !== url.origin) return json('Invalid request origin', 403)
      if (path === 'login') return await signIn(request, env, basePath)
      const value = localSession(request)
      if (value && settingsReady(env)) {
        await env.STUDY_DB.prepare('DELETE FROM sqrs_chat_sessions WHERE session_hash = ?')
          .bind(await sessionHash(env, value))
          .run()
      }
      return redirect(basePath + 'login', cookie('', 0, basePath))
    }
    if (!(await hasSession(request, env))) {
      return api
        ? json('请先登录私人对话', 401, { 'X-Chat-Session-Required': '1' })
        : redirect(basePath + 'login')
    }
    if (api) {
      if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
        return json('Invalid request origin', 403)
      }
      if (path === 'api/session' && request.method === 'GET') {
        return Response.json({ ok: true }, { headers })
      }
      if (path === 'api/history' || path.startsWith('api/history/')) {
        return await handleChatHistory(request, url, path, env.STUDY_DB)
      }
      if (path.startsWith('api/tools/')) return await handleChatTool(request, env, url, path)
      return await handleApi(request, env, basePath, { sessionAuthorized: true })
    }
    if (!get) return json('Method not allowed', 405)
    if (path) return redirect(basePath)
    const result = chatPage(await env.ASSETS.fetch(assetRequest))
    if (basePath !== '/chat/' && request.method === 'GET' && result.ok) {
      return new HTMLRewriter()
        .on('link[rel="manifest"],meta[name="apple-mobile-web-app-capable"]', {
          element(element) {
            element.remove()
          },
        })
        .transform(result)
    }
    return result
  } catch {
    return api
      ? json('Private chat is temporarily unavailable', 503)
      : loginPage(503, basePath, isAndroidShell(request))
  }
}
