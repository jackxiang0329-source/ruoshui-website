import { latexRuntimeRoute } from '../src/services/latexRuntime.ts'
import { createPdfHandoff } from './pdf-handoff.mjs'
import { downloadPdf } from './pdf-download.mjs'
import { readLatexRuntime } from './latex-runtime.mjs'
import { runAmdTool } from './amd-tools.mjs'
import { runMineruTool } from './mineru.mjs'
import { runNvidiaTool } from './nvidia-tools.mjs'
import { imageProviders, providerImage, seedanceTask, videoEnabled } from './native-media.mjs'
import {
  GitHubReadError,
  githubContentsUrl,
  githubIsRateLimited,
  maxPublicArchive,
  readGitHubContent,
} from '../src/services/githubContent.ts'
const imageModel = '@cf/black-forest-labs/flux-1-schnell'
const noStore = { 'Cache-Control': 'private, no-store' }
const json = (data, status = 200) => Response.json(data, { status, headers: noStore })
const problem = (message, status) => json({ error: { message } }, status)

async function githubContent(url, env) {
  const repo = url.searchParams.get('repo') ?? ''
  const path = url.searchParams.get('path') ?? ''
  const ref = url.searchParams.get('ref') ?? ''
  const parts = path ? path.split('/') : []
  if (
    !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repo) ||
    ['.', '..'].includes(repo.split('/')[1]) ||
    path.length > 1000 ||
    parts.some(
      (part) => !part || part === '.' || part === '..' || /[\\\x00-\x1f\x7f]/.test(part)
    ) ||
    ref.length > 200 ||
    /[\\\x00-\x1f\x7f]/.test(ref) ||
    (ref && ref.split('/').some((part) => !part || part === '.' || part === '..'))
  ) {
    return problem('请填写有效的 GitHub 仓库、分支和文件路径。', 400)
  }
  const where = { repo, path, ref }
  const target = githubContentsUrl(where)
  const token = env.GITHUB_READ_TOKEN
  const directPublicRead = () => publicArchive(where)
  let response
  try {
    response = await fetch(target.href, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SQRS-private-chat',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    return token ? problem('暂时无法连接 GitHub，请稍后重试。', 502) : directPublicRead()
  }
  if (!token && githubIsRateLimited(response)) return directPublicRead()
  try {
    return json(await readGitHubContent(response, where))
  } catch (error) {
    if (error instanceof GitHubReadError) return problem(error.message, error.status)
    return problem('GitHub 返回了无法读取的内容。', 502)
  }
}

async function publicArchive({ repo, ref }) {
  const version = (ref || 'HEAD').split('/').map(encodeURIComponent).join('/')
  const destinations = [
    `https://codeload.github.com/${repo}/zip/${version}`,
    `https://github.com/${repo}/archive/${version}.zip`,
  ]
  const responses = await Promise.allSettled(
    destinations.map((url) =>
      fetch(url, {
        headers: { 'User-Agent': 'SQRS-private-chat', Accept: 'application/zip' },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      })
    )
  )
  const available = responses.find((entry) => entry.status === 'fulfilled' && entry.value.ok)
  const first = responses.find((entry) => entry.status === 'fulfilled')
  const response = (available ?? first)?.value
  if (!response) {
    const timeout = responses.some(
      (entry) => entry.status === 'rejected' && entry.reason?.name === 'TimeoutError'
    )
    return problem(
      timeout
        ? 'GitHub 公开仓库下载超时，请稍后重试。'
        : '暂时无法下载 GitHub 公开仓库，请稍后重试。',
      502
    )
  }
  if (response.status === 404) return problem('找不到公开仓库或版本。私有仓库需要只读授权。', 404)
  if (!response.ok || !response.body) return problem('GitHub 公开仓库下载暂不可用。', 502)
  if (Number(response.headers.get('Content-Length')) > maxPublicArchive) {
    return problem('公开仓库压缩包超过 12 MB。可配置 GitHub 只读令牌后按目录读取。', 413)
  }
  return new Response(response.body, {
    headers: { ...noStore, 'Content-Type': 'application/zip', 'X-Content-Type-Options': 'nosniff' },
  })
}

async function readImageInput(request) {
  const reader = request.body?.getReader()
  if (!reader || request.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    return null
  const decoder = new TextDecoder()
  let length = 0
  let text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > 16 * 1024) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
  try {
    const { prompt, provider } = JSON.parse(text + decoder.decode())
    return typeof prompt === 'string'
      ? { prompt: prompt.trim(), provider: provider ?? 'flux' }
      : null
  } catch {
    return null
  }
}

async function generateImage(request, env) {
  const input = await readImageInput(request)
  if (!input?.prompt || input.prompt.length > 2048)
    return problem('请输入长度为 1–2048 字符的生图提示词。', 400)
  const { prompt, provider } = input
  if (!imageProviders(env).some(({ id }) => id === provider))
    return problem('此生图服务尚未配置。', 503)
  try {
    const image =
      provider === 'flux'
        ? (await env.CHAT_AI.run(imageModel, { prompt, steps: 4 })).image
        : await providerImage(env, provider, prompt, request.signal)
    const type = image?.startsWith('/9j/')
      ? 'image/jpeg'
      : image?.startsWith('iVBORw0KGgo')
        ? 'image/png'
        : image?.startsWith('UklGR') && atob(image.slice(0, 16)).slice(8, 12) === 'WEBP'
          ? 'image/webp'
          : ''
    if (!type || image.length > 12 * 1024 * 1024) return problem('生图服务没有返回有效图片。', 502)
    return json({ image, type })
  } catch (error) {
    if (/429|quota|neurons|limit|3040/i.test(String(error))) {
      return problem('生图额度已用完或服务正在限流，请稍后重试。', 429)
    }
    return problem('生图服务暂不可用，请稍后重试或修改提示词。', 502)
  }
}

async function videoTask(request, env, url) {
  const enabled = videoEnabled(env)
  const id = url.searchParams.get('id') ?? ''
  if (request.method === 'GET' && !id) return json({ enabled })
  if (!['GET', 'POST'].includes(request.method)) return problem('Method not allowed', 405)
  if (!enabled) return problem('Seedance 尚未配置。', 503)
  const input = request.method === 'POST' ? await readImageInput(request) : null
  if (request.method === 'POST' && (!input?.prompt || input.prompt.length > 2048))
    return problem('请输入 1–2048 字符的视频提示词。', 400)
  try {
    const result = await seedanceTask(
      env,
      request.method === 'GET' ? { id } : { prompt: input.prompt },
      request.signal
    )
    return result ? json(result) : problem('视频任务编号无效。', 400)
  } catch (error) {
    return problem(
      String(error).includes('429')
        ? 'Seedance 正在限流。'
        : 'Seedance 未返回结果，请检查模型权限或稍后重试。',
      String(error).includes('429') ? 429 : 502
    )
  }
}

export function handleChatTool(request, env, url, path) {
  if (path.startsWith(latexRuntimeRoute + '/')) {
    return readLatexRuntime(request, url, path)
  }
  if (path === 'api/tools/pdf-handoff') return createPdfHandoff(request, url)
  if (path === 'api/tools/pdf-download') return downloadPdf(request)
  if (path === 'api/tools/github') {
    return request.method === 'GET' ? githubContent(url, env) : problem('Method not allowed', 405)
  }
  if (path === 'api/tools/amd') return runAmdTool(request, env)
  if (path === 'api/tools/mineru') return runMineruTool(request, env, url)
  if (path === 'api/tools/nvidia') return runNvidiaTool(request, env)
  if (path === 'api/tools/video') return videoTask(request, env, url)
  if (path === 'api/tools/image') {
    if (request.method === 'GET') return json({ providers: imageProviders(env) })
    return request.method === 'POST'
      ? generateImage(request, env)
      : problem('Method not allowed', 405)
  }
  return problem('Unknown tool', 404)
}
