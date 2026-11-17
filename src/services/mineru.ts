import { readArchive, readEntry } from './chat/history/zipReader.js'

export const MINERU_MAX_PDF_BYTES = 32 * 1024 * 1024

export type MineruTask = {
  id: string
  state: 'waiting-file' | 'pending' | 'running' | 'converting' | 'done' | 'failed'
}

const maxArchiveBytes = 64 * 1024 * 1024
const maxTextBytes = 24 * 1024 * 1024

export async function mineruFiles(response: Response, signal: AbortSignal): Promise<File[]> {
  if (!response.body || Number(response.headers.get('Content-Length')) > maxArchiveBytes) {
    await response.body?.cancel().catch(() => {})
    throw new Error('在线提取最多支持 64 MB 的结果包，请下载完整 ZIP 后解压。')
  }
  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let total = 0
  try {
    for (;;) {
      signal.throwIfAborted()
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      total += value.byteLength
      if (total > maxArchiveBytes) {
        await reader.cancel()
        throw new Error('在线提取最多支持 64 MB 的结果包，请下载完整 ZIP 后解压。')
      }
      chunks.push(value as Uint8Array<ArrayBuffer>)
    }
  } finally {
    reader.releaseLock()
  }
  const archive = new File(chunks, 'mineru-output.zip')
  const files: File[] = []
  let textBytes = 0
  for await (const entry of readArchive(archive, (path) => /\.(md|tex|json)$/i.test(path))) {
    signal.throwIfAborted()
    textBytes += entry.size
    if (textBytes > maxTextBytes || files.length >= 40) {
      throw new Error('单文件结果较大，请下载完整 ZIP 后解压。')
    }
    const blob = await readEntry(entry)
    const name = entry.path.split('/').at(-1) ?? entry.path
    files.push(
      new File([blob], name, { type: name.endsWith('.json') ? 'application/json' : 'text/plain' })
    )
  }
  if (!files.length) {
    throw new Error('结果包中没有可单独下载的 Markdown、TeX 或 JSON。')
  }
  const order = ['md', 'tex', 'json']
  return files.sort(
    (a, b) =>
      order.indexOf(a.name.split('.').at(-1)?.toLowerCase() ?? '') -
      order.indexOf(b.name.split('.').at(-1)?.toLowerCase() ?? '')
  )
}
