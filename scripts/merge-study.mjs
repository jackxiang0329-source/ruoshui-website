import { access, cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  throw new Error('Usage: node scripts/merge-study.mjs <existing Pages output> <merged output>')
}
const source = resolve(input)
const destination = resolve(output)
const chat = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist-sqrs')

async function exists(path) {
  return access(path).then(
    () => true,
    () => false
  )
}

const newPath = relative(source, destination)
const inside = (path) =>
  path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep))
if (inside(newPath) || inside(relative(destination, source))) {
  throw new Error('Use separate input and output directories.')
}
if (inside(relative(chat, destination)) || inside(relative(destination, chat))) {
  throw new Error('Use a merged output directory outside dist-sqrs.')
}
if ((await exists(destination)) && (await readdir(destination)).length) {
  throw new Error('The merged output directory must be empty.')
}

for (const path of ['chat', 'functions', '_worker.js', '_routes.json', 'chat.html']) {
  if (await exists(resolve(source, path))) {
    throw new Error(`Integrate the existing ${path} routing manually to preserve it.`)
  }
}

const html = await readFile(resolve(source, 'index.html'), 'utf8')
const nav = /<nav\b[^>]*\baria-label=["']主导航["'][^>]*>[\s\S]*?<\/nav>/g
const originalNav = [...html.matchAll(nav)]
if (originalNav.length !== 1)
  throw new Error('Could not identify the study navigation in index.html.')
const entry = '<a class="nav-link" href="/chat/">AI 对话</a>'
const updated = html.replace(nav, (value) =>
  value.includes('href="/chat/"') ? value : value.replace('</nav>', entry + '</nav>')
)

const headersFile = resolve(source, '_headers')
const previousHeaders = (await exists(headersFile)) ? await readFile(headersFile, 'utf8') : ''
const chatHeaders = await readFile(resolve(chat, '_headers'), 'utf8')
await mkdir(destination, { recursive: true })
await cp(source, destination, { recursive: true })
await cp(chat, destination, { recursive: true })
await writeFile(resolve(destination, 'index.html'), updated)
await writeFile(
  resolve(destination, '_headers'),
  [previousHeaders.trimEnd(), chatHeaders.trim()].filter(Boolean).join('\n\n') + '\n'
)
