import { useEffect, useRef, useState } from 'react'
import { useProviders } from '../../services/providers.js'
import { errorMessage, readToolFile, requestTool, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

const TOPIC_MODEL = 'nvidia/llama-3.1-nemoguard-8b-topic-control'
const VIDEO_MODEL = 'nvidia/ai-synthetic-video-detector'

export const NvidiaTool = () => {
  const provider = useProviders((state) => state.services.find(({ id }) => id === 'nvidia'))
  const models =
    provider?.models.filter(({ kind }) => kind === 'embedding' || kind === 'moderation') ?? []
  const otherModels = provider?.models.filter(({ kind }) => kind === 'other') ?? []
  const [modelId, setModelId] = useState('')
  const model = models.find(({ id }) => id === modelId) ?? models[0]
  const [input, setInput] = useState('')
  const [policy, setPolicy] = useState('')
  const [inputType, setInputType] = useState('query')
  const [file, setFile] = useState<File | null>(null)
  const [out, setOut] = useState<{ text: string; file?: File } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const download = useFileUrl(out?.file ?? null)
  const needsPolicy = model?.model === TOPIC_MODEL
  const isEmbedding = model?.kind === 'embedding'

  useEffect(() => () => active.current?.abort(), [])

  const run = async () => {
    if (!model || active.current || (!input.trim() && !file)) {
      return
    }
    if (file && file.size > 200 * 1024) {
      setError('图片须小于 200 KB。')
      return
    }
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setOut(null)
    setError('')
    try {
      const response = await requestTool('nvidia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          route: model.id,
          input,
          policy,
          inputType,
          image: file ? await readToolFile(file) : undefined,
        }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]),
      })
      const data = (await response.json()) as { vector?: number[]; result?: string }
      if (!controller.signal.aborted) {
        if (data.vector) {
          const json = JSON.stringify({ model: model.model, embedding: data.vector })
          setOut({
            text: `${data.vector.length} 维向量\n前 16 个值 ${JSON.stringify(data.vector.slice(0, 16))}`,
            file: new File([json], 'nvidia-embedding.json', { type: 'application/json' }),
          })
        } else {
          setOut({ text: data.result ?? '' })
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(errorMessage(error))
      }
    } finally {
      active.current = null
      if (!controller.signal.aborted) {
        setBusy(false)
      }
    }
  }

  return (
    <section className={styles.pane} aria-label="NVIDIA 工具">
      {model ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void run()
          }}
        >
          <label>
            NVIDIA 模型
            <select
              value={model.id}
              disabled={busy}
              onChange={(event) => {
                setModelId(event.currentTarget.value)
                setFile(null)
                setOut(null)
                setError('')
              }}
            >
              {models.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.model} · {item.kind === 'embedding' ? '向量化' : '内容分类'}
                </option>
              ))}
            </select>
          </label>
          {needsPolicy ? (
            <label>
              用于分类的主题规则
              <textarea
                value={policy}
                required
                maxLength={2000}
                rows={2}
                onChange={(event) => setPolicy(event.currentTarget.value)}
              />
            </label>
          ) : null}
          <label>
            输入文本
            <textarea
              value={input}
              required={!file}
              maxLength={8000}
              rows={4}
              onChange={(event) => setInput(event.currentTarget.value)}
            />
          </label>
          {model.images ? (
            <label key={model.id}>
              PNG 或 JPEG 图片（可选，最大 200 KB）
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
              />
            </label>
          ) : null}
          {isEmbedding && !file ? (
            <label>
              用途
              <select
                value={inputType}
                onChange={(event) => setInputType(event.currentTarget.value)}
              >
                <option value="query">搜索词</option>
                <option value="passage">待索引内容</option>
              </select>
            </label>
          ) : null}
          <button
            type="submit"
            disabled={busy || (!input.trim() && !file) || (needsPolicy && !policy.trim())}
          >
            {busy ? '正在处理…' : isEmbedding ? '生成向量' : '运行分类'}
          </button>
        </form>
      ) : (
        <p>暂无 NVIDIA 工具可用，请在「模型服务」检查连接并刷新目录。</p>
      )}
      {error ? <p role="alert">{error}</p> : null}
      {out ? (
        <>
          <pre className={styles.preview}>{out.text}</pre>
          {download && out.file ? (
            <div className={styles.row}>
              <a href={download} download={out.file.name}>
                下载完整向量
              </a>
            </div>
          ) : null}
        </>
      ) : null}
      {otherModels.length ? (
        <details>
          <summary>目录中暂无法直接调用的模型（{otherModels.length} 项）</summary>
          <ul>
            {otherModels.map((item) => (
              <li key={item.id}>
                {item.model === VIDEO_MODEL ? (
                  <a
                    href="https://build.nvidia.com/nvidia/synthetic-video-detector"
                    target="_blank"
                    rel="noreferrer"
                  >
                    NVIDIA 视频检测申请入口
                  </a>
                ) : (
                  item.model
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
