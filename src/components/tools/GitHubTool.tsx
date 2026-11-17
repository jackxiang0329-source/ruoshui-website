import { useEffect, useRef, useState } from 'react'
import { isAcceptedExt } from '../../services/attachments.js'
import type { RepoLocation, RepositoryContent } from '../../services/githubContent.js'
import { browseArchive, readArchive } from './githubArchive.js'
import { addToolFile, errorMessage, requestTool } from './toolActions.js'
import { openTool } from './toolState.js'
import styles from './Tools.module.css'

function repoFromInput(input: string) {
  const value = input.trim()
  const link = value.match(/^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)\/?$/i)
  return (link?.[1] ?? value).replace(/\.git$/, '')
}

export const GitHubTool = () => {
  const [repo, setRepo] = useState('')
  const [ref, setRef] = useState('')
  const [content, setContent] = useState<RepositoryContent | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)
  const archive = useRef<{ repo: string; ref: string; bytes: Uint8Array } | null>(null)
  useEffect(() => () => current.current?.abort(), [])

  const browse = async (where: RepoLocation) => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    setError('')
    setBusy(true)
    try {
      let data: RepositoryContent
      if (archive.current?.repo === where.repo && archive.current.ref === where.ref) {
        data = browseArchive(archive.current.bytes, where)
      } else {
        const query = new URLSearchParams(where)
        const response = await requestTool(`github?${query}`, { signal: controller.signal })
        if (response.headers.get('Content-Type')?.startsWith('application/zip')) {
          const bytes = await readArchive(response)
          if (controller.signal.aborted) {
            return
          }
          archive.current = { repo: where.repo, ref: where.ref, bytes }
          data = browseArchive(bytes, where)
        } else {
          data = (await response.json()) as RepositoryContent
        }
      }
      if (!controller.signal.aborted) {
        setContent(data)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(errorMessage(error))
      }
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false)
      }
    }
  }
  return (
    <section className={styles.pane} aria-label="GitHub 仓库">
      <form
        className={styles.repoForm}
        onSubmit={(event) => {
          event.preventDefault()
          setContent(null)
          archive.current = null
          void browse({ repo: repoFromInput(repo), ref: ref.trim(), path: '' })
        }}
      >
        <label>
          GitHub 仓库
          <input
            value={repo}
            required
            autoFocus
            placeholder="owner/repo 或仓库网址"
            onChange={(event) => setRepo(event.currentTarget.value)}
          />
        </label>
        <label>
          分支、标签或提交
          <input
            value={ref}
            placeholder="留空使用默认分支"
            onChange={(event) => setRef(event.currentTarget.value)}
          />
        </label>
        <button type="submit" disabled={busy}>
          打开仓库
        </button>
      </form>
      {busy ? <p role="status">正在读取 GitHub…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {content ? (
        <>
          <div className={styles.row}>
            {content.path ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void browse({
                    repo: content.repo,
                    ref: content.ref,
                    path: content.path.split('/').slice(0, -1).join('/'),
                  })
                }}
              >
                上一级
              </button>
            ) : null}
            <span className={styles.path}>
              {content.repo}
              {content.path && ` / ${content.path}`}
            </span>
          </div>
          {content.kind === 'directory' ? (
            <>
              {content.possiblyTruncated ? <p>目录最多显示 GitHub 返回的 1,000 项。</p> : null}
              <ul className={styles.entries}>
                {content.entries.map((entry) => (
                  <li key={entry.path}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void browse({ repo: content.repo, ref: content.ref, path: entry.path })
                      }}
                    >
                      {entry.name}
                      {entry.type === 'dir' ? '/' : ''}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <pre className={styles.preview}>{content.text}</pre>
              <div className={styles.row}>
                <button
                  type="button"
                  onClick={() =>
                    addToolFile(
                      new File(
                        [content.text],
                        isAcceptedExt(content.name) ? content.name : `${content.name}.txt`,
                        { type: 'text/plain' }
                      )
                    )
                  }
                >
                  添加到聊天草稿
                </button>
                {/\.tex$/i.test(content.name) ? (
                  <button
                    type="button"
                    onClick={() =>
                      openTool('latex', { source: content.text, filename: content.name })
                    }
                  >
                    在 LaTeX 打开
                  </button>
                ) : null}
              </div>
            </>
          )}
        </>
      ) : (
        <p>公开仓库可直接读取。私有仓库授权由站长在 Cloudflare 配置。</p>
      )}
    </section>
  )
}
