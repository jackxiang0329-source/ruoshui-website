import { useEffect, useRef, useState } from 'react'
import { addToolFile, errorMessage, requestTool, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

export const ImageTool = () => {
  const [providers, setProviders] = useState<{ id: string; label: string }[]>([])
  const [provider, setProvider] = useState('')
  const [prompt, setPrompt] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)
  const url = useFileUrl(file)
  useEffect(() => {
    const controller = new AbortController()
    void requestTool('image', { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as { providers: { id: string; label: string }[] }
        if (!controller.signal.aborted) {
          setProviders(data.providers)
          setProvider(data.providers[0]?.id ?? '')
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(error))
        }
      })
    return () => {
      controller.abort()
      current.current?.abort()
    }
  }, [])

  const generate = async () => {
    if (!prompt.trim() || !provider || current.current) {
      return
    }
    const job = new AbortController()
    current.current = job
    setBusy(true)
    setError('')
    try {
      const response = await requestTool('image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), provider }),
        signal: AbortSignal.any([job.signal, AbortSignal.timeout(90000)]),
      })
      const { image, type } = (await response.json()) as { image: string; type: string }
      const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0))
      if (!job.signal.aborted) {
        setFile(
          new File(
            [bytes],
            `sqrs-image.${{ 'image/png': 'png', 'image/webp': 'webp' }[type] ?? 'jpg'}`,
            { type }
          )
        )
      }
    } catch (error) {
      if (!job.signal.aborted) {
        setError(errorMessage(error))
      }
    } finally {
      current.current = null
      if (!job.signal.aborted) {
        setBusy(false)
      }
    }
  }
  return (
    <section className={styles.pane} aria-label="AI 生图">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void generate()
        }}
      >
        <label>
          生图模型
          <select
            value={provider}
            disabled={busy || !providers.length}
            onChange={(event) => setProvider(event.currentTarget.value)}
          >
            {!providers.length ? <option value="">暂无可用模型</option> : null}
            {providers.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          生图提示词
          <textarea
            value={prompt}
            maxLength={2048}
            rows={3}
            autoFocus
            required
            placeholder="描述想生成的图片"
            onChange={(event) => setPrompt(event.currentTarget.value)}
          />
        </label>
        <button type="submit" disabled={busy || !prompt.trim() || !provider}>
          {busy ? '生成中…' : '生成图片'}
        </button>
      </form>
      <p>仅向所选生图服务商发送提示词，生成会使用该服务的额度。</p>
      {error ? <p role="alert">{error}</p> : null}
      {url && file ? (
        <>
          <img className={styles.image} alt="生成的图片" src={url} />
          <div className={styles.row}>
            <a href={url} download={file.name}>
              下载图片
            </a>
            <button type="button" onClick={() => addToolFile(file)}>
              添加到聊天草稿
            </button>
          </div>
        </>
      ) : null}
    </section>
  )
}
