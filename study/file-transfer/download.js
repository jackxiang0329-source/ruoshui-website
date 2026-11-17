const status = document.querySelector('#status')
const download = document.querySelector('#download')
const share = document.querySelector('#share')

async function prepare() {
  const fragment = location.hash.slice(1)
  if (!/^[a-f0-9]{64}$/.test(fragment))
    throw new Error('链接缺少解密密钥。请复制包含 # 后内容的完整链接。')
  const rawKey = Uint8Array.from(fragment.match(/../g), (value) => parseInt(value, 16))
  const path = location.pathname.endsWith('/') ? location.pathname.slice(0, -1) : location.pathname
  const response = await fetch(path + '/payload', { cache: 'no-store', credentials: 'omit' })
  if (!response.ok) throw new Error('链接已过期或当前网络未能取到文件，请回到对话生成新链接。')
  const encrypted = new Uint8Array(await response.arrayBuffer())
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt'])
  let data
  try {
    data = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: encrypted.slice(0, 12) },
        key,
        encrypted.subarray(12)
      )
    )
  } catch {
    throw new Error('文件解密失败，请重新复制完整链接。')
  }
  const nameLength = new DataView(data.buffer).getUint16(0)
  const fileData = data.subarray(2 + nameLength)
  const decoder = new TextDecoder()
  if (nameLength > 1024 || decoder.decode(fileData.subarray(0, 5)) !== '%PDF-')
    throw new Error('文件内容无效。')
  const name = decoder.decode(data.subarray(2, 2 + nameLength)).replace(/[/\\\u0000-\u001f]/g, '_')
  const file = new File([fileData], name || 'document.pdf', { type: 'application/pdf' })
  const url = URL.createObjectURL(file)
  download.href = url
  download.download = file.name
  document.querySelector('#actions').hidden = false
  status.textContent = file.name + ' 已就绪'
  try {
    if (navigator.canShare?.({ files: [file] })) {
      share.hidden = false
      share.onclick = () =>
        navigator.share({ files: [file] }).catch((error) => {
          if (error.name !== 'AbortError') status.textContent = '系统保存未完成，可点「下载 PDF」。'
        })
    }
  } catch {
    share.hidden = true
  }
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) URL.revokeObjectURL(url)
  })
}
prepare().catch((error) => {
  status.textContent = error.message
})
