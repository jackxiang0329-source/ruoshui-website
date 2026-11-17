import { BOOKS, initialState, searchBooks, safeUrl, escapeHtml as esc } from './model.mjs'
const $ = (selector) => document.querySelector(selector)
let books = BOOKS
let state = initialState()
let category = '全部',
  query = '',
  activeBook = ''
function openDialog(dialog) {
  dialog.showModal()
  document.body.style.overflow = 'hidden'
}
function closeDialog(dialog) {
  dialog.close()
  if (!document.querySelector('dialog[open]')) document.body.style.overflow = ''
}
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) document.body.style.overflow = ''
  })
  d.addEventListener('click', (e) => {
    if (e.target === d) {
      const r = d.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeDialog(d)
    }
  })
})
document
  .querySelectorAll('[data-close]')
  .forEach((b) => b.addEventListener('click', () => closeDialog(b.closest('dialog'))))

function art(kind) {
  const start =
      '<svg viewBox="0 0 160 100" fill="none" stroke="currentColor" stroke-width=".8" aria-hidden="true">',
    end = '</svg>'
  const variants = {
    integral:
      '<path d="M10 76H152M33 92V8" opacity=".35"/><path d="M15 72C40 72 42 13 74 22S112 92 150 37"/><path d="M33 76V64M43 76V44M53 76V28M63 76V23M73 76V22M83 76V27M93 76V41M103 76V59M113 76V67M123 76V64M133 76V55" opacity=".3"/>',
    wave: '<path d="M5 70H155M25 90V9" opacity=".35"/><path d="M5 50C30 0 50 0 75 50S125 100 155 50M5 55C30 10 50 10 75 55S125 100 155 55M5 60C30 20 50 20 75 60S125 100 155 60M5 65C30 30 50 30 75 65S125 100 155 65"/>',
    triangle:
      '<path d="M20 82L68 10l71 72zm0 0 85-35-37-37m37 37-12 35m-25-72 25 72"/><circle cx="82" cy="58" r="25"/><circle cx="82" cy="58" r="2" fill="currentColor"/>',
    polygon:
      '<path d="M80 4l48 18 20 44-43 29H49L12 57l21-35zM80 4l25 91L33 22l115 44L12 57l116-35L49 95z"/><path d="M80 4 49 95M33 22l72 73M12 57 128 22" opacity=".3"/>',
    circles:
      '<circle cx="60" cy="48" r="37"/><circle cx="100" cy="48" r="37"/><circle cx="80" cy="67" r="26"/><path d="M23 48h114M80 10v82" opacity=".4"/><circle cx="80" cy="18" r="2" fill="currentColor"/>',
    product:
      '<path d="M26 80V20h18v60m-26-60h34m-34 60h34M60 50h12m-6-6v12m12-6h12m6-6v12m7-6h12"/><path d="M120 58c14-30 27 3 14 0s-25-30-14 0"/><path d="M16 93h135" opacity=".25"/>',
    network:
      '<path d="M30 17l50 32 50-32M30 83l50-34 50 34M30 17v66h100V17zM30 17l100 66M130 17 30 83" opacity=".55"/><g fill="currentColor" stroke="none"><circle cx="30" cy="17" r="5"/><circle cx="80" cy="49" r="7"/><circle cx="130" cy="17" r="5"/><circle cx="30" cy="83" r="5"/><circle cx="130" cy="83" r="5"/></g><circle cx="80" cy="49" r="20"/>',
    blocks:
      '<path d="M10 20h36v45H10zM62 20h36v45H62zM114 20h36v45h-36zM46 42h16m36 0h16M25 80h110M80 65v15"/><path d="M17 30h22m-22 8h22m-22 8h15M69 30h22m-22 8h22m-22 8h15M121 30h22m-22 8h22m-22 8h15" opacity=".5"/>',
    squiggle:
      '<path d="M24 55C8 27 52 8 65 20S114 3 129 24s27 38 6 50-37 21-58 7S35 91 24 55Z"/><path d="M34 51c-12-20 20-35 33-24s40-14 53 2 18 31 2 39-29 15-45 5-35 8-43-22Z" opacity=".4"/><path d="M80 10v80M10 50h140" opacity=".25"/>',
  }
  return start + (variants[kind] || variants.integral) + end
}
function cover(b) {
  return `<div class="book-cover" style="--cover-bg:${esc(b.bg)};--cover-fg:${esc(b.fg)}"><div class="cover-english">${esc(b.en)}</div><div class="cover-title">${esc(b.short)}</div><div class="cover-art">${art(b.art)}</div><div class="cover-footer">${esc(b.coverSub)}</div></div>`
}
function renderBooks() {
  const found = searchBooks(category, query, [], books)
  $('#book-grid').innerHTML = found
    .map(
      (b) =>
        `<article class="book-card"><button class="cover-button" data-open="${esc(b.id)}" aria-label="查看${esc(b.title)}档案">${cover(b)}</button><div class="book-label">${esc(b.category)}</div><h3><button data-open="${esc(b.id)}">${esc(b.title)}</button></h3><p class="book-desc">${esc(b.topic)}</p></article>`
    )
    .join('')
  $('#result-count').textContent =
    `${query ? '搜索结果' : '书目索引'} / ${String(found.length).padStart(2, '0')} 部`
  $('#books-empty').hidden = found.length > 0
  $('#empty-copy').textContent = '试试“积分”“证明”或“智能体”。'
  $('#clear-filters').hidden = category === '全部' && !query
  document.querySelectorAll('[data-category]').forEach((b) => {
    b.classList.toggle('active', b.dataset.category === category)
    b.setAttribute('aria-pressed', String(b.dataset.category === category))
  })
}
function setCategory(value) {
  category = value
  renderBooks()
}
function resetFilters() {
  query = ''
  category = '全部'
  $('#search').value = ''
  renderBooks()
}
const searchBox = $('#search')
const touchSearch = matchMedia('(max-width: 800px), (pointer: coarse)')
searchBox.addEventListener('input', (e) => {
  query = e.target.value
  renderBooks()
})
searchBox.addEventListener('focus', () => {
  if (touchSearch.matches) {
    searchBox.scrollIntoView({ behavior: 'instant', block: 'start' })
  }
})
document
  .querySelectorAll('[data-category]')
  .forEach((b) => b.addEventListener('click', () => setCategory(b.dataset.category)))
document.querySelectorAll('[data-jump-category]').forEach((b) =>
  b.addEventListener('click', () => {
    query = ''
    $('#search').value = ''
    setCategory(b.dataset.jumpCategory)
  })
)
$('#clear-filters').addEventListener('click', resetFilters)
$('#empty-reset').addEventListener('click', resetFilters)
function focusSearch() {
  if (!touchSearch.matches) {
    $('#shelf').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }
  searchBox.focus({ preventScroll: true })
}
$('#search-shortcut').addEventListener('click', focusSearch)
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
    !document.querySelector('dialog[open]')
  ) {
    e.preventDefault()
    focusSearch()
  }
})

function renderDetail() {
  const book = books.find(({ id }) => id === activeBook)
  if (!book) return
  const links = state.links.filter((item) => item.bookId === book.id && safeUrl(item.url))
  $('#detail-content').innerHTML = `
    <div class="detail-header">
      <div class="detail-cover">${cover(book)}</div>
      <div><span class="detail-tags">${esc(book.category)} / 阅读档案</span>
        <h2 id="detail-title">${esc(book.title)}</h2><p>${esc(book.description)}</p></div>
    </div>
    <div class="detail-block"><h3>阅读线索</h3><ul>${book.scope.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>
    ${book.record ? `<div class="detail-block"><h3>已核验的项目记录</h3><p>${esc(book.record)}</p><p class="source-note">${esc(book.source || '')}</p></div>` : ''}
    ${
      links.length
        ? `<div class="detail-block"><h3>资料链接</h3><ul class="detail-links">${links
            .map(
              (item) =>
                `<li><a href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer">${esc(item.label)} ↗</a></li>`
            )
            .join('')}</ul></div>`
        : ''
    }
  `
}

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-open]')
  if (!trigger || !books.some(({ id }) => id === trigger.dataset.open)) return
  activeBook = trigger.dataset.open
  renderDetail()
  openDialog($('#detail-dialog'))
})

function renderNotes() {
  const notes = [...state.notes].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  $('#notes-count').textContent = `${String(notes.length).padStart(2, '0')} 则`
  $('#notes-list').innerHTML =
    notes
      .map((note) => {
        const book = books.find(({ id }) => id === note.bookId)
        return `<article class="note-row">
      <div class="note-kicker"><span>${esc(note.date.replaceAll('-', '.'))}</span><span class="note-type">${esc(note.type)}</span><span>${esc(note.page)}</span><span class="note-origin">${esc(note.origin)}</span></div>
      <h3>${esc(note.title)}</h3><p class="note-body">${esc(note.body)}</p><div class="note-source">${esc(note.source || book?.title || '独立札记')}</div>
    </article>`
      })
      .join('') || '<div class="notes-empty">暂无已发布的札记。</div>'
}

async function loadPublished() {
  try {
    const response = await fetch('/api/study', { cache: 'no-cache' })
    if (!response.ok) return
    const published = await response.json()
    if (
      !Array.isArray(published.books) ||
      !Array.isArray(published.notes) ||
      !Array.isArray(published.links)
    )
      return
    books = published.books
    state = published
    document.querySelectorAll('.project [data-open]').forEach((button) => {
      button.disabled = !books.some(({ id }) => id === button.dataset.open)
    })
    renderBooks()
    renderNotes()
    if ($('#detail-dialog').open) renderDetail()
  } catch {
    // The original public catalog remains readable during an outage.
  }
}

// A family of rotated cardioids: r = 1 + cos(theta).
const group = $('#hero-curves')
for (let i = 0; i < 11; i++) {
  const rotation = (i - 5) * 0.14,
    points = []
  for (let j = 0; j <= 300; j++) {
    const theta = (j / 300) * Math.PI * 2,
      r = 79 * (1 + Math.cos(theta))
    const x = r * Math.cos(theta),
      y = r * Math.sin(theta)
    points.push(
      `${j ? 'L' : 'M'}${(255 + x * Math.cos(rotation) - y * Math.sin(rotation)).toFixed(2)},${(207 + x * Math.sin(rotation) + y * Math.cos(rotation)).toFixed(2)}`
    )
  }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', points.join(' '))
  path.setAttribute('opacity', String(0.24 + Math.abs(i - 5) * 0.07))
  group.append(path)
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting)
          document
            .querySelectorAll('.nav-link')
            .forEach((a) =>
              a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`)
            )
    },
    { rootMargin: '-10% 0px -60% 0px' }
  )
  ;['home', 'projects', 'shelf', 'notes'].forEach((id) =>
    observer.observe(document.getElementById(id))
  )
}
renderBooks()
renderNotes()

void loadPublished()
