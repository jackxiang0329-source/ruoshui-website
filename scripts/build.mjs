import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildSync } from 'esbuild'

const inStudy = process.argv.includes('--sqrs')
const base = inStudy ? '/chat/' : '/'
const privateChat = process.argv.includes('--private-chat')
const root = inStudy ? 'dist-sqrs' : 'dist'
const output = inStudy ? root + '/chat' : root
const result = spawnSync(
  process.execPath,
  [resolve('node_modules/@rspack/cli/bin/rspack.js'), 'build', '-c', 'scripts/config/rspack.config.ts'],
  {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      RUOSHUI_CHAT_BASE_PATH: base,
      RUOSHUI_CHAT_PRIVATE: String(privateChat),
      RUOSHUI_CHAT_OUTPUT: output,
    },
    stdio: 'inherit',
  }
)
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

const write = (file, data) => writeFileSync(`${root}/${file}`, data)
if (inStudy) {
  const manifest = JSON.parse(readFileSync(`${output}/manifest.webmanifest`, 'utf8'))
  Object.assign(manifest, { id: base, scope: base, start_url: base })
  for (const icon of manifest.icons) icon.src = `${base}${icon.src.replace(/^\//, '')}`
  write('chat/manifest.webmanifest', JSON.stringify(manifest, null, 2) + '\n')
  const headers = readFileSync(`${output}/_headers`, 'utf8').replace(/^\//gm, base)
  write('_headers', headers)
  for (const file of ['_headers', '_routes.json']) rmSync(`${output}/${file}`)
  write(
    '_routes.json',
    JSON.stringify(
      {
        version: 1,
        include: ['/chat', '/chat/api/*'],
        exclude: [],
      },
      null,
      2
    ) + '\n'
  )
}
buildSync({
  absWorkingDir: process.cwd(),
  outfile: `${root}/_worker.js`,
  bundle: true,
  format: 'esm',
  stdin: {
    resolveDir: process.cwd(),
    sourcefile: 'standalone-worker.mjs',
    contents: `
import { handleApi } from './server/gateway.mjs'

const APP_BASE = ${JSON.stringify(base)}
export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (APP_BASE !== '/' && url.pathname === APP_BASE.slice(0, -1)) {
      url.pathname = APP_BASE
      return Response.redirect(url, 308)
    }
    return url.pathname.startsWith(APP_BASE + 'api/')
      ? handleApi(request, env, APP_BASE)
      : env.ASSETS.fetch(request)
  },
}
`,
  },
})
