import { useEffect, useState } from 'react'
import { addToolFile, useFileUrl } from './toolActions.js'
import styles from './Tools.module.css'

let draft = { source: '', filename: 'artifact.html' }
const previewPolicy =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'\">"

export const ArtifactTool = ({
  source: initialSource,
  filename: initialFilename,
}: {
  source?: string
  filename?: string
}) => {
  const [source, setSource] = useState(initialSource ?? draft.source)
  const [name, setName] = useState(initialFilename ?? draft.filename)
  const [preview, setPreview] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const canPreview = /\.(html?|svg)$/i.test(name)
  useEffect(() => {
    draft = { source, filename: name }
    setFile(
      source
        ? new File([source], name.replace(/[\\/\r\n]/g, '_') || 'artifact.txt', {
            type: 'text/plain',
          })
        : null
    )
  }, [source, name])
  const url = useFileUrl(file)
  return (
    <section className={styles.pane} aria-label="作品台">
      <label>
        文件名
        <input
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.currentTarget.value)}
        />
      </label>
      <label>
        源码
        <textarea
          value={source}
          className={styles.source}
          rows={12}
          spellCheck={false}
          maxLength={512 * 1024}
          onChange={(event) => setSource(event.currentTarget.value)}
        />
      </label>
      <div className={styles.row}>
        {canPreview ? (
          <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)}>
            {preview ? '关闭预览' : '预览 HTML / SVG'}
          </button>
        ) : null}
        {url && file ? (
          <>
            <a href={url} download={file.name}>
              下载源码
            </a>
            <button type="button" onClick={() => addToolFile(file)}>
              加入聊天草稿
            </button>
          </>
        ) : null}
      </div>
      {preview && canPreview ? (
        <iframe
          title="作品预览"
          sandbox=""
          className={styles.artifactPreview}
          srcDoc={previewPolicy + source}
        />
      ) : null}
    </section>
  )
}
