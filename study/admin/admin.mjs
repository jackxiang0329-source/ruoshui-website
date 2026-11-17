import { BOOKS, NOTE_TYPES } from '/model.mjs'

const $ = (id) => document.getElementById(id)
const categories = [...new Set(BOOKS.map(({ category }) => category))]
const arts = [...new Set(BOOKS.map(({ art }) => art))]
const fields = {
  books: [
    ['title', '书名', 160],
    ['short', '封面标题', 48],
    ['en', '英文题名', 160],
    ['category', '分类', categories],
    ['topic', '主题', 160],
    ['keywords', '关键词', 300],
    ['art', '封面图样', arts],
    ['coverSub', '封面副标题', 100],
    ['bg', '封面背景', 'color'],
    ['fg', '封面文字', 'color'],
    ['description', '简介', 'textarea'],
    ['scope', '阅读线索（每行一条）', 'textarea'],
    ['record', '项目记录', 'textarea'],
    ['source', '来源', 200],
  ],
  notes: [
    ['title', '标题', 100],
    ['type', '类型', NOTE_TYPES],
    ['bookId', '关联书目', 'books'],
    ['page', '页码或位置', 80],
    ['source', '来源', 200],
    ['body', '正文', 'textarea'],
  ],
  links: [
    ['label', '链接名称', 80],
    ['bookId', '关联书目', 'required-book'],
    ['url', '地址', 'url'],
  ],
}
let revision
let content
let selected = ''
let formChanged = false
let unpublished = false
let busy = false

const status = (message) => {
  $('status').textContent = message
}
const kind = () => $('kind').value
const options = (control, values) =>
  control.replaceChildren(
    ...values.map((item) =>
      typeof item === 'string' ? new Option(item, item) : new Option(item[1], item[0])
    )
  )

async function api(endpoint, method = 'GET', body) {
  const response = await fetch('/api/study-admin/' + endpoint, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? `后台请求失败 (${response.status})`)
  return data
}

function renderForm(item) {
  $('record').hidden = !item
  $('fields').replaceChildren()
  formChanged = false
  if (!item) return
  for (const [key, text, type] of fields[kind()]) {
    const label = document.createElement('label')
    label.textContent = text
    const select = Array.isArray(type) || type === 'books' || type === 'required-book'
    const input = document.createElement(
      select ? 'select' : type === 'textarea' ? 'textarea' : 'input'
    )
    input.name = key
    if (select) {
      const books = content.books.map((book) => [book.id, book.title])
      options(
        input,
        Array.isArray(type) ? type : type === 'books' ? [['', '独立札记'], ...books] : books
      )
      if (type === 'required-book') input.required = true
    } else if (type === 'textarea') {
      label.className = 'wide'
      input.rows = 4
      input.maxLength = key === 'body' ? 8000 : key === 'scope' ? 4515 : 2000
    } else {
      input.type = typeof type === 'string' ? type : 'text'
      if (typeof type === 'number') input.maxLength = type
    }
    if (['title', 'short', 'topic', 'description', 'body', 'label', 'url'].includes(key))
      input.required = true
    input.value = Array.isArray(item[key]) ? item[key].join('\n') : (item[key] ?? '')
    label.append(input)
    $('fields').append(label)
  }
  $('remove').hidden = !selected
}

function render() {
  const entries = content[kind()]
  options(
    $('records'),
    entries.map((item) => [item.id, item.title || item.label])
  )
  $('records').value = selected
  renderForm(entries.find((item) => item.id === selected))
}

function reselect() {
  selected = content[kind()][0]?.id ?? ''
  $('kind').dataset.current = kind()
  render()
}

function openEditor(data) {
  if (!data.content || !Number.isSafeInteger(data.revision))
    throw new Error('后台返回的内容格式不正确')
  revision = data.revision
  content = data.content
  $('login').hidden = true
  $('editor').hidden = false
  reselect()
}

function saveRecord() {
  const key = kind()
  const list = content[key]
  const existing = list.find((record) => record.id === selected)
  const values = Object.fromEntries(new FormData($('record')))
  const item = { ...existing, ...values, id: selected || crypto.randomUUID() }
  if (key === 'books')
    item.scope = values.scope
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  if (key === 'notes') {
    item.date = existing?.date ?? new Date().toISOString().slice(0, 10)
    item.updatedAt = new Date().toISOString()
    item.origin = existing?.origin ?? '个人札记'
  }
  if (existing) content[key] = list.map((record) => (record.id === selected ? item : record))
  else list.push(item)
  selected = item.id
  unpublished = true
  render()
  status('已保存到待发布内容')
}

async function run(action) {
  if (busy) return
  busy = true
  const buttons = [...document.querySelectorAll('button')]
  buttons.forEach((button) => {
    button.disabled = true
  })
  try {
    await action()
  } catch (error) {
    status(error.message)
  } finally {
    busy = false
    buttons.forEach((button) => {
      button.disabled = false
    })
  }
}

const keepForm = () => {
  if (!formChanged) return true
  if (!$('record').reportValidity()) return false
  saveRecord()
  return true
}

$('login').addEventListener('submit', (event) => {
  event.preventDefault()
  void run(async () => {
    const input = $('login').elements.token
    await api('login', 'POST', { token: input.value })
    input.value = ''
    openEditor(await api('content'))
    status('')
  })
})

$('kind').addEventListener('change', () => {
  const next = kind()
  $('kind').value = $('kind').dataset.current
  if (busy || !keepForm()) return
  $('kind').value = next
  reselect()
})

$('records').addEventListener('change', (event) => {
  const next = event.target.value
  if (busy || !keepForm()) {
    event.target.value = selected
    return
  }
  selected = next
  render()
})

$('add').addEventListener('click', () => {
  if (!keepForm()) return
  selected = ''
  $('records').value = ''
  renderForm({
    bg: '#344b4c',
    fg: '#f1eee1',
    category: categories[0],
    art: arts[0],
    type: NOTE_TYPES[0],
  })
  $('fields').querySelector('input,select,textarea')?.focus()
})
$('record').addEventListener('input', () => {
  formChanged = true
})
$('record').addEventListener('submit', (event) => {
  event.preventDefault()
  if (!busy) saveRecord()
})

$('remove').addEventListener('click', () => {
  if (!selected || !confirm('从待发布内容移除这条记录？')) return
  if (
    kind() === 'books' &&
    [...content.notes, ...content.links].some(({ bookId }) => bookId === selected)
  ) {
    status('请先调整关联这本书的札记与资料链接')
    return
  }
  content[kind()] = content[kind()].filter(({ id }) => id !== selected)
  unpublished = true
  reselect()
  status('已移除。发布后公开页面才会更新')
})

$('publish').addEventListener('click', () => {
  if (!keepForm()) return
  void run(async () => {
    const data = await api('content', 'PUT', { revision, content })
    revision = data.revision
    content = data.content
    unpublished = false
    render()
    status(`已发布，当前版本 ${revision}`)
  })
})

$('logout').addEventListener('click', () => {
  if ((unpublished || formChanged) && !confirm('还有未发布的改动。仍要退出吗？')) return
  void run(async () => {
    await api('logout', 'POST')
    unpublished = false
    formChanged = false
    location.reload()
  })
})

$('export').addEventListener('click', () => {
  if (!keepForm()) return
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'sqrs-study-backup.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})
function importContent(data) {
  if (
    !Array.isArray(data?.notes) ||
    !Array.isArray(data?.links) ||
    (!Array.isArray(data.books) && data.schemaVersion !== 1)
  ) {
    throw new Error('请选择书房导出的 JSON 备份')
  }
  if (!confirm('将备份载入待发布内容？请检查其中是否包含私密札记。')) return
  if (Array.isArray(data.books)) {
    content = { books: data.books, notes: data.notes, links: data.links }
  } else {
    const notes = new Map(content.notes.map((note) => [note.id, note]))
    for (const note of data.notes) {
      if (typeof note?.id !== 'string') continue
      const previous = notes.get(note.id)
      if (!previous || Date.parse(note.updatedAt) > Date.parse(previous.updatedAt))
        notes.set(note.id, note)
    }
    const links = new Map(content.links.map((link) => [link.id, link]))
    for (const link of data.links) {
      if (typeof link?.id === 'string' && !links.has(link.id)) links.set(link.id, link)
    }
    content = { books: content.books, notes: [...notes.values()], links: [...links.values()] }
  }
  unpublished = true
  reselect()
  status('备份已载入。检查后可发布到书房')
}

$('legacy').addEventListener('click', () => {
  if (!keepForm()) return
  void run(async () => {
    const saved = localStorage.getItem('zhiye-study-v1')
    if (!saved) throw new Error('此浏览器没有旧版的书房记录')
    importContent(JSON.parse(saved))
  })
})
$('import').addEventListener('click', () => $('backup').click())
$('backup').addEventListener('change', (event) => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || !keepForm()) return
  void run(async () => {
    if (file.size > 1_000_000) throw new Error('备份文件超过 1 MB')
    importContent(JSON.parse(await file.text()))
  })
})

window.addEventListener('beforeunload', (event) => {
  if (!unpublished && !formChanged) return
  event.preventDefault()
  event.returnValue = ''
})

void api('content').then(openEditor, (error) => {
  if (error.message !== '请先登录站长后台') status(error.message)
})
