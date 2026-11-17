export type RepoLocation = { repo: string; path: string; ref: string }
type Entry = { name: string; path: string; type: 'dir' | 'file' }
export type RepositoryContent = RepoLocation &
  (
    | { kind: 'directory'; entries: Entry[]; possiblyTruncated: boolean }
    | { kind: 'file'; text: string; name: string }
  )

type GitHubFile = { type: string; size: number; name: string; encoding?: string; content?: string }
export const maxGitHubFile = 384 * 1024
export const maxPublicArchive = 12 * 1024 * 1024

export class GitHubReadError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export function githubContentsUrl({ repo, path, ref }: RepoLocation) {
  const escaped = path.split('/').map(encodeURIComponent).join('/')
  const url = new URL(`/repos/${repo}/contents/${escaped}`, 'https://api.github.com')
  if (ref) {
    url.searchParams.set('ref', ref)
  }
  return url
}

function decodeFile(result: GitHubFile) {
  const unsupported = new GitHubReadError(415, '此入口支持读取 UTF-8 文本文件。')
  if (result?.size > maxGitHubFile) {
    throw new GitHubReadError(413, '该文件超过 384 KB，请在 GitHub 上查看。')
  }
  if (
    result?.type !== 'file' ||
    result.encoding !== 'base64' ||
    typeof result.content !== 'string'
  ) {
    throw unsupported
  }
  try {
    const raw = atob(result.content)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i)
    }
    return decodeRepositoryText(bytes)
  } catch {
    throw unsupported
  }
}

export function decodeRepositoryText(bytes: Uint8Array) {
  if (bytes.includes(0)) {
    throw new GitHubReadError(415, '此入口支持读取 UTF-8 文本文件。')
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new GitHubReadError(415, '此入口支持读取 UTF-8 文本文件。')
  }
}

export function githubIsRateLimited(response: Response) {
  return (
    response.status === 429 ||
    (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')
  )
}

export async function readGitHubContent(
  response: Response,
  location: RepoLocation
): Promise<RepositoryContent> {
  if (response.status === 404) {
    throw new GitHubReadError(404, '找不到仓库、分支或文件。私有仓库需要只读授权。')
  }
  if (githubIsRateLimited(response)) {
    throw new GitHubReadError(429, 'GitHub 访问限流，请稍后重试。')
  }
  if (response.status === 403) {
    throw new GitHubReadError(403, 'GitHub 拒绝了读取请求，请检查仓库授权。')
  }
  if (!response.ok) {
    throw new GitHubReadError(502, 'GitHub 请求失败，请检查仓库地址和只读授权。')
  }
  const result = (await response.json()) as GitHubFile | Entry[]
  if (Array.isArray(result)) {
    return {
      kind: 'directory',
      ...location,
      entries: result
        .filter(({ type }) => type === 'file' || type === 'dir')
        .map(({ name, path, type }) => ({ name, path, type })),
      possiblyTruncated: result.length >= 1000,
    }
  }
  const text = decodeFile(result)
  return { kind: 'file', ...location, name: result.name, text }
}
