import { useEffect, useRef, useState } from 'react'
import { Button } from '../base/Button.js'
import { CHAT_ORIGIN, RHMATH_ORIGIN, handoffPacket, handoffTaskPacket, handoffFilesPacket, handoffUrl, isHandoffSignal } from '../../services/rhmathHandoff.mjs'

/** Only the explicitly chosen reply, task or local draft files are transferred. No credentials or session history. */
export function RhmathPublicationButton({ text, intent = 'reference', files }: { text: string; intent?: 'reference' | 'task'; files?: File[] }) {
  const task = intent === 'task'
  const withFiles = task && !!files?.length
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => {
    setBusy(false)
    setStatus('')
    return () => cleanup.current?.()
  }, [text, intent, files])
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = task ? 'publication-task.md' : 'chat-answer.md'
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
      packet = withFiles && files ? handoffFilesPacket(nonce, text, files) : task ? handoffTaskPacket(nonce, text) : handoffPacket(nonce, text)
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : '无法准备交接。')
      return
    }
    if (!window.confirm(withFiles ? `将这条需求和 ${files?.length} 份原始资料直接交给 RHMath 出版工作台？仅在两个浏览器窗口之间传递所选资料，不发送 API Key、历史，也不调用模型。` : task ? '将这条需求直接交给 RHMath 出版工作台？仅发送需求文字，不发送 API Key、聊天历史或附件，不在聊天端调用模型。' : '将本条完整回答发送到 RHMath 出版工作台？不会发送 API Key、其他聊天或原始附件，也不会自动调用模型。')) return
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
        finish(withFiles ? '需求和原始资料已进入 RHMath；请确认生成。' : task ? '出版需求已进入 RHMath 输入框；请确认生成。' : '正文已进入 RHMath 参考资料；请在工作台确认生成。')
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
      <Button size="s" variant="outlined" disabled={busy} onClick={start}>{withFiles ? '出版需求与资料' : task ? '直接出版需求' : 'RHMath 专业出版'}</Button>
      {status ? (
        <span role="status" style={{ fontSize: 12, maxWidth: '100%', overflowWrap: 'anywhere' }}>
          {status}{withFiles && !busy ? ' 若未接收资料，请在工作台重新选择原件。' : ''}{' '}
          {!busy ? <>{text.trim() ? <button type="button" onClick={download}>下载 Markdown</button> : null}{' '}<a href={RHMATH_ORIGIN + '/latex.html'} target="_blank" rel="noreferrer">打开工作台</a></> : null}
        </span>
      ) : null}
    </>
  )
}
