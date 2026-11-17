import { unzipSync } from 'fflate'
import {
  decodeRepositoryText,
  maxGitHubFile,
  maxPublicArchive,
  type RepoLocation,
  type RepositoryContent,
} from '../../services/githubContent.js'

export async function readArchive(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) {
    throw new Error('GitHub 未返回可读取的仓库压缩包。')
  }
  const chunks: Uint8Array[] = []
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    length += value.byteLength
    if (length > maxPublicArchive) {
      await reader.cancel()
      throw new Error('公开仓库压缩包超过 12 MB。可配置 GitHub 只读令牌后按目录读取。')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export function browseArchive(archive: Uint8Array, where: RepoLocation): RepositoryContent {
  const entries = new Map<string, { name: string; path: string; type: 'dir' | 'file' }>()
  const prefix = where.path ? `${where.path}/` : ''
  let match: string | null = null
  const files = unzipSync(archive, {
    filter(file) {
      const path = file.name.slice(file.name.indexOf('/') + 1)
      if (!path || path.split('/').some((piece) => piece === '..' || piece === '.')) {
        return false
      }
      if (path === where.path) {
        if (file.originalSize > maxGitHubFile) {
          throw new Error('该文件超过 384 KB，请在 GitHub 上查看。')
        }
        match = file.name
        return true
      }
      if (path.startsWith(prefix) && path.length > prefix.length) {
        const rest = path.slice(prefix.length)
        const [name] = rest.split('/')
        if (name && !entries.has(name)) {
          entries.set(name, {
            name,
            path: prefix + name,
            type: rest.includes('/') ? 'dir' : 'file',
          })
        }
      }
      return false
    },
  })
  if (match !== null) {
    return {
      ...where,
      kind: 'file',
      name: where.path.split('/').at(-1) ?? '文件',
      text: decodeRepositoryText(files[match]),
    }
  }
  if (where.path && !entries.size) {
    throw new Error('在此 GitHub 仓库版本中找不到该文件或目录。')
  }
  return {
    ...where,
    kind: 'directory',
    entries: Array.from(entries.values()).slice(0, 1000),
    possiblyTruncated: entries.size > 1000,
  }
}
