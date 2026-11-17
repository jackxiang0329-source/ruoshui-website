import { spawnSync } from 'node:child_process'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { stageLatex } from './stage-latex.mjs'
import './check-latex.mjs'

const result = spawnSync(process.execPath, ['scripts/build.mjs', '--sqrs', '--private-chat'], {
  stdio: 'inherit',
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

const stage = 'dist-study'
await rm(stage, { recursive: true, force: true })
await mkdir(stage)
await cp('dist-sqrs/chat', stage + '/chat', { recursive: true })
await cp('study/chat-access.css', stage + '/chat/access.css')
await cp('study/chat-access.js', stage + '/chat/access.js')
await cp('study/chat-sw.js', stage + '/chat/sw.js')
await stageLatex(stage + '/chat/static/latex')
for (const file of [
  'index.html',
  'app.js',
  'model.mjs',
  'style.css',
  'favicon.svg',
  'admin',
  'file-transfer',
]) {
  await cp('study/' + file, stage + '/' + file, { recursive: true })
}
const routes = {
  version: 1,
  include: [
    '/chat',
    '/chat/*',
    '/chat-browser',
    '/chat-browser/*',
    '/file-transfer/*',
    '/admin',
    '/api/study',
    '/api/study-admin/*',
  ],
  exclude: ['/chat/static/*'],
}
await writeFile(stage + '/_routes.json', JSON.stringify(routes, null, 2) + '\n')
const chatHeaders = await readFile('dist-sqrs/_headers', 'utf8')
await writeFile(
  stage + '/_headers',
  chatHeaders +
    `
/chat/static/latex/worker.js
  Content-Security-Policy: default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; connect-src 'self' data: https://packages.siglum.org

/admin/*
  Cache-Control: no-store
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
`
)
await build({
  entryPoints: ['server/sqrs-worker.mjs'],
  outfile: stage + '/_worker.js',
  bundle: true,
  format: 'esm',
  target: 'es2022',
})
