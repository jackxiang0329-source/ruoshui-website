import { useEffect, useState } from 'react'
import { appUrl } from '../../app/basePath.js'
import { request } from '../../services/api/client.js'
import { addDraftFiles } from '../../services/chat/drafts.js'
import { useChatStore } from '../../services/chat/store.js'
import { showToast } from '../base/toastState.js'
import { closeTool, useToolView } from './toolState.js'

export const requestTool = (url: string, options: RequestInit = {}) =>
  request(appUrl(`api/tools/${url}`), { cache: 'no-store', ...options })

export function addToolFile(file: File) {
  const { activeId, importingHistory } = useChatStore.getState()
  if (importingHistory) {
    return
  }
  const view = useToolView.getState().view
  void addDraftFiles(activeId, [file]).then((error) => {
    if (error) {
      showToast({ ...error, type: 'error' })
    } else if (useToolView.getState().view === view) {
      closeTool()
    }
  })
}

export function useFileUrl(file: Blob | null) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const objectUrl = file ? URL.createObjectURL(file) : ''
    setUrl(objectUrl)
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [file])
  return url
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

export function readToolFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('无法读取文件。'))
    reader.readAsDataURL(file)
  })
}
