import { useEffect, useRef, useState } from 'react'
import { Button } from '../base/Button.js'
import { CHAT_ORIGIN, RHMATH_ORIGIN, handoffPacket, handoffUrl, isHandoffSignal } from '../../services/rhmathHandoff.mjs'

/** Only the explicitly chosen final reply is transferred. No credentials, attachments or entire session. */
export function RhmathPublicationButton({ text }: { text: string }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [text])
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'chat-answer.md'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  const start = () => {
    cleanup.current?.()
    setStatus('')
    if (location.origin !== CHAT_ORIGIN) {
      setStatus('当前域名不支持直连交接，请下载正文后导入 RHMath。')
      return
    }
    let nonce: string
    let packet: ReturnType<typeof handoffPacket>
    try {
      nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
      packet = handoffPacket(nonce, text)
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : '无法准备交接。')
      return
    }
    if (!window.confirm('将本条完整回答发送到 RHMath 出版工作台？不会发送 API Key、其他聊天或原始附件，也不会自动调用模型。')) return
    const child = window.open(handoffUrl(nonce), '_blank')
    if (!child) {
      setStatus('新窗口被阻止，请下载正文后导入。')
      return
    }
    setBusy(true)
    let sent = false
    const stop = () => {
      window.removeEventListener('message', receive)
      window.clearTimeout(timer)
      cleanup.current = null
    }
    const finish = (notice: string) => {
      stop()
      setBusy(false)
      setStatus(notice)
    }
    const receive = (event: MessageEvent) => {
      if (event.origin !== RHMATH_ORIGIN || event.source !== child) return
      if (!sent && isHandoffSignal(event.data, 'rhmath:ready', nonce)) {
        sent = true
        child.postMessage(packet, RHMATH_ORIGIN)
      } else if (sent && isHandoffSignal(event.data, 'rhmath:accepted', nonce)) {
        finish('正文已进入 RHMath 参考资料；请在工作台确认生成。')
      } else if (isHandoffSignal(event.data, 'rhmath:declined', nonce)) {
        finish('工作台未接收正文，可下载后手动导入。')
      }
    }
    const timer = window.setTimeout(() => finish('未收到工作台确认，可能是页面版本或浏览器限制。可下载正文后手动导入。'), 90000)
    cleanup.current = stop
    window.addEventListener('message', receive)
    setStatus('等待 RHMath 工作台确认接收…')
  }
  return (
    <>
      <Button size="s" variant="outlined" disabled={busy} onClick={start}>RHMath 专业出版</Button>
      {status ? (
        <span role="status" style={{ fontSize: 12, maxWidth: '100%', overflowWrap: 'anywhere' }}>
          {status}{' '}
          {!busy ? <><button type="button" onClick={download}>下载 Markdown</button>{' '}<a href={RHMATH_ORIGIN + '/latex.html'} target="_blank" rel="noreferrer">打开工作台</a></> : null}
        </span>
      ) : null}
    </>
  )
}
