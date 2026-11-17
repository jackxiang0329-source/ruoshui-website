import { BOOKS, NOTE_TYPES, initialState, safeUrl } from '../study/model.mjs'

const categories = new Set(BOOKS.map(({ category }) => category))
const styles = new Set(BOOKS.map(({ art }) => art))
const idPattern = /^[a-z0-9_-]{1,120}$/i
const colorPattern = /^#[0-9a-f]{6}$/i

function field(value, max, label, optional = false) {
  if (optional && value === undefined) return ''
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) {
    throw new Error(`请检查${label}（最多 ${max} 字）`)
  }
  return value.trim()
}

function id(value) {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new Error('记录编号格式错误')
  return value
}

function unique(items) {
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('记录编号重复')
  return items
}

export function seedContent() {
  const baseline = initialState()
  return { books: BOOKS, notes: baseline.notes, links: baseline.links }
}

export function validateContent(raw) {
  if (!raw || !Array.isArray(raw.books) || !Array.isArray(raw.notes) || !Array.isArray(raw.links)) {
    throw new Error('需要书目、札记和资料链接清单')
  }
  if (raw.books.length > 200 || raw.notes.length > 1000 || raw.links.length > 1000) {
    throw new Error('记录数量超过书房上限')
  }

  const books = unique(
    raw.books.map((book) => {
      if (
        !book ||
        !categories.has(book.category) ||
        !styles.has(book.art) ||
        typeof book.bg !== 'string' ||
        !colorPattern.test(book.bg) ||
        typeof book.fg !== 'string' ||
        !colorPattern.test(book.fg) ||
        !Array.isArray(book.scope) ||
        book.scope.length > 15
      ) {
        throw new Error('书目分类、封面或阅读线索格式错误')
      }
      return {
        id: id(book.id),
        title: field(book.title, 160, '书名'),
        short: field(book.short, 48, '封面标题'),
        en: field(book.en, 160, '英文题名', true),
        category: book.category,
        topic: field(book.topic, 160, '主题'),
        keywords: field(book.keywords, 300, '关键词', true),
        bg: book.bg,
        fg: book.fg,
        art: book.art,
        coverSub: field(book.coverSub, 100, '封面副标题', true),
        description: field(book.description, 2000, '书目简介'),
        scope: book.scope.map((line) => field(line, 300, '阅读线索')),
        record: field(book.record, 2000, '校勘记录', true),
        source: field(book.source, 200, '来源', true),
      }
    })
  )
  const booksById = new Set(books.map((book) => book.id))
  const notes = unique(
    raw.notes.map((note) => {
      if (
        !note ||
        !NOTE_TYPES.includes(note.type) ||
        typeof note.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(note.date) ||
        typeof note.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(note.updatedAt)) ||
        (note.bookId !== '' && !booksById.has(note.bookId))
      ) {
        throw new Error('札记分类、日期或关联书目无效')
      }
      return {
        id: id(note.id),
        title: field(note.title, 100, '札记标题'),
        body: field(note.body, 8000, '札记内容'),
        bookId: note.bookId,
        type: note.type,
        page: field(note.page, 80, '页码', true),
        date: note.date,
        updatedAt: new Date(note.updatedAt).toISOString(),
        origin: note.origin === '资料摘记' ? '资料摘记' : '个人札记',
        source: field(note.source, 200, '来源', true),
      }
    })
  )
  const links = unique(
    raw.links.map((link) => {
      const url =
        link && typeof link.url === 'string' && link.url.length <= 2000 && safeUrl(link.url)
      if (!url || !booksById.has(link.bookId)) throw new Error('资料链接或关联书目无效')
      return { id: id(link.id), bookId: link.bookId, label: field(link.label, 80, '链接名称'), url }
    })
  )
  return { books, notes, links }
}
