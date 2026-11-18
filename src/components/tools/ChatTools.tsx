import { isLocalChat } from '../../app/basePath.js'
import { Modal } from '../base/Modal.js'
import { AmdTool } from './AmdTool.js'
import { NewsTool } from './NewsTool.js'
import { NvidiaTool } from './NvidiaTool.js'
import { ArtifactTool } from './ArtifactTool.js'
import { GitHubTool } from './GitHubTool.js'
import { ImageTool } from './ImageTool.js'
import { MineruTool } from './MineruTool.js'
import { VideoTool } from './VideoTool.js'
import { LatexTool } from './LatexTool.js'
import { closeTool, openTool, useToolView } from './toolState.js'
import styles from './Tools.module.css'

const panels = [
  ['github', 'GitHub'],
  ['latex', 'LaTeX'],
  ['news', '最新新闻'],
  ['image', 'AI 生图'],
  ['artifact', '作品台'],
  ['video', '视频生成'],
  ['amd', 'AMD 工具'],
  ['nvidia', 'NVIDIA 工具'],
  ['mineru', 'MinerU PDF 识别'],
] as const
const availablePanels = isLocalChat
  ? panels.filter(([tool]) => tool === 'latex' || tool === 'artifact')
  : panels

export const ChatTools = () => {
  const view = useToolView((state) => state.view)
  if (!view) {
    return null
  }
  return (
    <Modal
      title="对话工具"
      closable
      onClose={closeTool}
      className={styles.dialog}
      mainClassName={styles.main}
    >
      <nav className={styles.tabs} aria-label="对话工具">
        {availablePanels.map(([tool, label]) => (
          <button
            type="button"
            key={tool}
            aria-pressed={view.tool === tool}
            onClick={() => {
              if (view.tool !== tool) {
                openTool(tool)
              }
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {view.tool === 'github' ? <GitHubTool /> : null}
      {view.tool === 'latex' ? (
        <LatexTool
          key={view.filename}
          filename={view.filename}
          source={view.source}
          reply={view.reply}
        />
      ) : null}
      {view.tool === 'news' ? <NewsTool /> : null}
      {view.tool === 'image' ? <ImageTool /> : null}
      {view.tool === 'amd' ? <AmdTool /> : null}
      {view.tool === 'nvidia' ? <NvidiaTool /> : null}
      {view.tool === 'mineru' ? <MineruTool /> : null}
      {view.tool === 'video' ? <VideoTool /> : null}
      {view.tool === 'artifact' ? (
        <ArtifactTool key={view.filename} source={view.source} filename={view.filename} />
      ) : null}
    </Modal>
  )
}
