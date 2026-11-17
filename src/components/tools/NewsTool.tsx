import { useState } from 'react'
import { getDraft, setDraftText } from '../../services/chat/drafts.js'
import { useChatStore } from '../../services/chat/store.js'
import { useProviders } from '../../services/providers.js'
import { setSearch } from '../../services/settings.js'
import { closeTool } from './toolState.js'
import styles from './Tools.module.css'

export function NewsTool() {
  const [topic, setTopic] = useState('')
  const [period, setPeriod] = useState('24 小时')
  const sharedSearch = useProviders((state) => state.sharedSearch)
  return (
    <form
      className={styles.pane}
      onSubmit={(event) => {
        event.preventDefault()
        const query = topic.trim()
        if (!query || !sharedSearch) {
          return
        }
        const session = useChatStore.getState().activeId
        const previous = getDraft(session).text.trim()
        setDraftText(
          session,
          [`新闻分析：过去 ${period}，${query}`, previous].filter(Boolean).join('\n\n')
        )
        setSearch(true)
        closeTool()
      }}
    >
      <label>
        新闻主题
        <input
          value={topic}
          maxLength={240}
          required
          placeholder="例如 AI 行业、国际经济、某家公司"
          onChange={(event) => setTopic(event.currentTarget.value)}
        />
      </label>
      <label>
        报道时间
        <select value={period} onChange={(event) => setPeriod(event.currentTarget.value)}>
          <option value="24 小时">过去 24 小时</option>
          <option value="7 天">过去 7 天</option>
        </select>
      </label>
      {!sharedSearch ? <p role="status">当前无法使用站点联网搜索。</p> : null}
      <button type="submit" disabled={!topic.trim() || !sharedSearch}>
        填入对话并开启搜索
      </button>
    </form>
  )
}
