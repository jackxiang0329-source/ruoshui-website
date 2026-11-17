import { useEffect, useRef, useState } from 'react'
import { errorMessage, requestTool } from './toolActions.js'
import styles from './Tools.module.css'

type VideoTask = {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'expired' | 'cancelled'
  url?: string
}
const statusNames = {
  queued: '排队中',
  running: '生成中',
  succeeded: '已完成',
  failed: '失败',
  expired: '超时',
  cancelled: '已取消',
}
let lastTask: VideoTask | null = null

export const VideoTool = () => {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [prompt, setPrompt] = useState('')
  const [task, setTask] = useState(lastTask)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void requestTool('video', { signal: controller.signal })
      .then(async (result) => {
        const data = (await result.json()) as { enabled: boolean }
        if (!controller.signal.aborted) {
          setEnabled(data.enabled)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(cause))
        }
      })
    return () => {
      controller.abort()
      request.current?.abort()
    }
  }, [])

  const run = async (refresh = false) => {
    if (request.current || (refresh ? !task : !prompt.trim())) {
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await requestTool(
        refresh && task ? `video?id=${encodeURIComponent(task.id)}` : 'video',
        {
          signal: controller.signal,
          ...(refresh
            ? {}
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt: prompt.trim() }),
              }),
        }
      )
      const result = (await response.json()) as VideoTask
      if (!controller.signal.aborted) {
        lastTask = result
        setTask(result)
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(errorMessage(cause))
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) {
        setBusy(false)
      }
    }
  }
  const pending = task?.status === 'queued' || task?.status === 'running'
  return (
    <section className={styles.pane} aria-label="豆包视频生成">
      {enabled === false ? (
        <p>Seedance 待配置。在 Cloudflare 设置模型 ID 和火山方舟密钥后可使用。</p>
      ) : null}
      {enabled === true ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void run()
          }}
        >
          <label>
            视频提示词
            <textarea
              value={prompt}
              rows={4}
              maxLength={2048}
              required
              onChange={(event) => setPrompt(event.currentTarget.value)}
            />
          </label>
          <button type="submit" disabled={busy || pending || !prompt.trim()}>
            提交到 Seedance
          </button>
          <p>仅向火山方舟发送提示词。提交会创建生成任务并使用方舟账户额度。</p>
        </form>
      ) : null}
      {task && enabled ? (
        <div className={styles.row} role="status">
          <span>
            {statusNames[task.status]} · {task.id}
          </span>
          {pending ? (
            <button type="button" disabled={busy} onClick={() => void run(true)}>
              刷新状态
            </button>
          ) : null}
          {task.url ? (
            <a href={task.url} target="_blank" rel="noreferrer">
              打开生成的视频
            </a>
          ) : null}
        </div>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  )
}
