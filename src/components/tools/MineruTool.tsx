import { useEffect, useRef, useState } from 'react'
import { appUrl } from '../../app/basePath.js'
import { MINERU_MAX_PDF_BYTES, mineruFiles, type MineruTask } from '../../services/mineru.js'
import { errorMessage, requestTool, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

const taskKey = 'ruoshui-chat:mineru-task'
const states = {
  'waiting-file': '等待文件确认',
  pending: '排队中',
  running: '正在识别',
  converting: '正在生成导出格式',
  done: '转换完成',
  failed: 'MinerU 未能识别该 PDF',
}

function getTask(): MineruTask | null {
  try {
    const id = sessionStorage.getItem(taskKey)
    return id ? { id, state: 'pending' } : null
  } catch {
    return null
  }
}

function FileLink({ file }: { file: File }) {
  const href = useFileUrl(file)
  return href ? (
    <a href={href} download={file.name}>
      {file.name}
    </a>
  ) : null
}

function MineruOutput({ id }: { id: string }) {
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const archive = `mineru?id=${encodeURIComponent(id)}&archive=1`
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(90_000)])
    void requestTool(archive, { signal })
      .then((response) => mineruFiles(response, signal))
      .then((result) => {
        if (!controller.signal.aborted) {
          setFiles(result)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(cause))
        }
      })
    return () => controller.abort()
  }, [archive, retry])
  return (
    <>
      <div className={styles.row}>
        <a href={appUrl(`api/tools/${archive}`)} download="mineru-output.zip">
          下载完整 ZIP
        </a>
        {files.map((file, index) => (
          <FileLink key={`${file.name}-${index}`} file={file} />
        ))}
      </div>
      {!files.length && !error ? <p role="status">正在读取单文件结果…</p> : null}
      {error ? (
        <div className={styles.row}>
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError('')
              setRetry(retry + 1)
            }}
          >
            重试读取单文件
          </button>
        </div>
      ) : null}
    </>
  )
}

export const MineruTool = () => {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [task, setTask] = useState(getTask)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pollError, setPollError] = useState('')
  const job = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    void requestTool('mineru', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as { enabled: boolean }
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
      job.current?.abort()
    }
  }, [])

  const pendingId = task && !['done', 'failed'].includes(task.state) ? task.id : undefined
  useEffect(() => {
    if (!enabled || !pendingId || pollError) {
      return
    }
    const controller = new AbortController()
    let timeout: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const response = await requestTool(`mineru?id=${encodeURIComponent(pendingId)}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(35_000)]),
        })
        const updated = (await response.json()) as MineruTask
        if (!controller.signal.aborted) {
          setTask(updated)
          if (!['done', 'failed'].includes(updated.state)) {
            timeout = setTimeout(() => void poll(), 5000)
          }
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setPollError(errorMessage(cause))
        }
      }
    }
    void poll()
    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [enabled, pendingId, pollError])

  const submit = async () => {
    if (!file || job.current || pendingId) {
      return
    }
    if (!/\.pdf$/i.test(file.name) || file.size > MINERU_MAX_PDF_BYTES) {
      setError('请选择 32 MB 以内的 PDF。')
      return
    }
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await requestTool(`mineru?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        body: file,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]),
      })
      const data = (await response.json()) as MineruTask
      if (!controller.signal.aborted) {
        setTask(data)
        setPollError('')
        try {
          sessionStorage.setItem(taskKey, data.id)
        } catch {
          // The active panel can still finish without session storage.
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(errorMessage(cause))
      }
    } finally {
      job.current = null
      if (!controller.signal.aborted) {
        setBusy(false)
      }
    }
  }

  const clearTask = () => {
    setTask(null)
    setPollError('')
    try {
      sessionStorage.removeItem(taskKey)
    } catch {
      // The panel can clear its current task without session storage.
    }
  }

  return (
    <section className={styles.pane} aria-label="MinerU PDF 识别">
      {enabled === false ? <p>在 Cloudflare 配置 MINERU_API_KEY 后可使用。</p> : null}
      {enabled ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <label>
            PDF 文件（最大 32 MB）
            <input
              type="file"
              accept=".pdf,application/pdf"
              required
              disabled={busy || !!pendingId}
              onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
            />
          </label>
          <p>文件会上传至 MinerU，识别文字、公式和表格，并导出 Markdown、TeX 和 JSON。</p>
          <button type="submit" disabled={busy || !!pendingId || !file}>
            {busy ? '正在上传…' : '识别并转换'}
          </button>
        </form>
      ) : null}
      {enabled && task ? <p role="status">{states[task.state]}</p> : null}
      {enabled && task?.state === 'done' ? <MineruOutput key={task.id} id={task.id} /> : null}
      {pollError ? (
        <div className={styles.row}>
          <p role="alert">{pollError}</p>
          <button type="button" onClick={() => setPollError('')}>
            重试查询
          </button>
          <button type="button" onClick={clearTask}>
            开始新任务
          </button>
        </div>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  )
}
