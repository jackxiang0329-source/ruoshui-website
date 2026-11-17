import { appUrl } from '../../app/basePath.js'
import { request } from '../../services/api/client.js'

export async function preparePdfHandoff(file: File) {
  const name = new TextEncoder().encode(file.name.slice(0, 150))
  const data = new Uint8Array(2 + name.length + file.size)
  new DataView(data.buffer).setUint16(0, name.length)
  data.set(name, 2)
  data.set(new Uint8Array(await file.arrayBuffer()), 2 + name.length)
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt'])
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)
  const response = await request(appUrl('api/tools/pdf-handoff'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: new Blob([iv, encrypted]),
    signal: AbortSignal.timeout(30000),
  })
  const { id } = (await response.json()) as { id: string }
  if (!/^[a-f0-9]{48}$/.test(id)) {
    throw new Error('没有收到可用的浏览器链接。')
  }
  const fragment = Array.from(secret, (value) => value.toString(16).padStart(2, '0')).join('')
  return new URL('/file-transfer/' + id + '#' + fragment, location.origin).href
}
