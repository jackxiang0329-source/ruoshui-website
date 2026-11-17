import { appUrl } from '../../app/basePath.js'

export function submitPdfDownload(file: File) {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = appUrl('api/tools/pdf-download')
  form.enctype = 'multipart/form-data'
  form.hidden = true
  const input = document.createElement('input')
  input.type = 'file'
  input.name = 'pdf'
  const transfer = new DataTransfer()
  transfer.items.add(file)
  input.files = transfer.files
  if (input.files?.length !== 1) {
    throw new Error('浏览器未能准备下载文件。')
  }
  form.append(input)
  document.body.append(form)
  try {
    form.submit()
  } finally {
    window.setTimeout(() => form.remove(), 1000)
  }
}
