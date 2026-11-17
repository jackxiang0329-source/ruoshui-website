import { create } from 'zustand'

type Tool = 'github' | 'latex' | 'image' | 'artifact' | 'video' | 'amd' | 'nvidia' | 'mineru'
type ToolView = { tool: Tool; source?: string; filename?: string }

export const useToolView = create<{ view: ToolView | null }>(() => ({ view: null }))
export const openTool = (tool: Tool, file?: { source: string; filename: string }) =>
  useToolView.setState({ view: { tool, ...file } })
export const closeTool = () => useToolView.setState({ view: null })
