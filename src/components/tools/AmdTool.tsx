import { useEffect, useRef, useState } from 'react'
import { useProviders } from '../../services/providers.js'
import { errorMessage, readToolFile, requestTool, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

const operations = { ocr: '文档识别', speech: '文字转语音', decision: '是非判断' }

export const AmdTool = () => {
  const services = useProviders((state) => state.services)
  const models = services.flatMap((service) =>
    service.models.flatMap((model) =>
      service.id.startsWith('amd-') &&
      (model.kind === 'ocr' || model.kind === 'speech' || model.kind === 'decision')
        ? [{ id: model.id, kind: model.kind, service: service.label, label: model.model }]
        : []
    )
  )
  const [modelId, setModelId] = useState('')
  const model = models.find(({ id }) => id === modelId) ?? models[0]
  const [document, setDocument] = useState<File | null>(null)
  const [input, setInput] = useState('')
  const [question, setQuestion] = useState('')
  const [output, setOutput] = useState<File | null>(null)
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = useRef<AbortController | null>(null)
  const url = useFileUrl(output)
  useEffect(() => () => job.current?.abort(), [])

  const run = async () => {
    if (!model || job.current) {
      return
    }
    if (document && model.kind === 'ocr' && document.size > 8 * 1024 * 1024) {
      setError('文件大小须在 8 MB 以内。')
      return
    }
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    setError('')
    setResult('')
    setOutput(null)
    try {
      const payload =
        model.kind === 'ocr' && document
          ? { document: await readToolFile(document) }
          : { input, question }
      const response = await requestTool('amd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ route: model.id, ...payload }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]),
      })
      if (model.kind === 'speech') {
        const blob = await response.blob()
        if (!controller.signal.aborted) {
          setOutput(new File([blob], 'amd-speech.mp3', { type: 'audio/mpeg' }))
        }
      } else {
        const data = (await response.json()) as { result: string }
        if (!controller.signal.aborted) {
          setResult(data.result)
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(errorMessage(error))
      }
    } finally {
      job.current = null
      if (!controller.signal.aborted) {
        setBusy(false)
      }
    }
  }

  if (!model) {
    return (
      <p>
        请在 Cloudflare 配置 AMD API Key，然后到「模型服务」刷新模型。可用的 AMD 工具会在这里显示。
      </p>
    )
  }

  const speech = model.kind === 'speech'
  return (
    <section className={styles.pane} aria-label="AMD 工具">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void run()
        }}
      >
        <label>
          AMD 模型
          <select
            value={model.id}
            disabled={busy}
            onChange={(event) => {
              setModelId(event.currentTarget.value)
              setDocument(null)
              setInput('')
              setQuestion('')
              setResult('')
              setOutput(null)
              setError('')
            }}
          >
            {models.map(({ id, label, service, kind }) => (
              <option key={id} value={id}>
                {service} · {label} · {operations[kind]}
              </option>
            ))}
          </select>
        </label>
        {model.kind === 'ocr' ? (
          <label key={model.id}>
            PDF 或图片（最大 8 MB）
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              required
              onChange={(event) => setDocument(event.currentTarget.files?.[0] ?? null)}
            />
          </label>
        ) : (
          <label>
            {speech ? '要朗读的文字' : '判断所需的背景'}
            <textarea
              value={input}
              rows={4}
              required
              maxLength={speech ? 4096 : 32000}
              onChange={(event) => setInput(event.currentTarget.value)}
            />
          </label>
        )}
        {model.kind === 'decision' ? (
          <label>
            要判断的是非问题
            <textarea
              value={question}
              rows={2}
              required
              maxLength={2048}
              onChange={(event) => setQuestion(event.currentTarget.value)}
            />
          </label>
        ) : null}
        <p>输入会发送给 {model.service} 并使用 AMD 额度。请勿上传隐私或保密材料。</p>
        <button type="submit" disabled={busy}>
          {busy ? '处理中…' : operations[model.kind]}
        </button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      {result ? <pre className={styles.preview}>{result}</pre> : null}
      {url && output ? (
        <div className={styles.row}>
          <audio controls src={url} aria-label="生成的音频" />
          <a href={url} download={output.name}>
            下载 MP3
          </a>
        </div>
      ) : null}
    </section>
  )
}
