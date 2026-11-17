import { createHash } from 'node:crypto'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const base = 'https://packages.siglum.org/releases/tl2026-0cc2592f50103429'
const manifestHash = 'ad16c58e79097e14a148a913adadca9797f6228b7468426ad18b032193f79198'
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function fetchVerified(path, expected) {
  const response = await fetch(`${base}/${path}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok)
    throw new Error(`Could not download Siglum runtime ${path}: HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (sha256(bytes) !== expected) throw new Error(`Invalid SHA-256 for Siglum runtime ${path}`)
  return bytes
}

export async function stageLatex(destination) {
  const manifest = JSON.parse(await fetchVerified('runtime.json', manifestHash))
  await mkdir(destination, { recursive: true })
  await Promise.all([
    copyFile(
      fileURLToPath(import.meta.resolve('@siglum/engine/worker')),
      `${destination}/worker.js`
    ),
    ...['wasm/busytex.js', 'xzwasm.js'].map(async (path) => {
      const bytes = await fetchVerified(path, manifest.files[path].sha256)
      await writeFile(`${destination}/${path.split('/').at(-1)}`, bytes)
    }),
  ])
}
