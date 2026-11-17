import { create } from 'zustand'

type Tool =
  | 'github'
  | 'latex'
  | 'image'
  | 'artifact'
  | 'video'
  | 'amd'
  | 'nvidia'
  | 'mineru'
  | 'news'
type ToolView = { tool: Tool; source?: string; filename?: string; reply?: string }

export const useToolView = create<{ view: ToolView | null }>(() => ({ view: null }))
export const openTool = (tool: Tool, file?: Omit<ToolView, 'tool'>) =>
  useToolView.setState({ view: { tool, ...file } })
export const closeTool = () => useToolView.setState({ view: null })
