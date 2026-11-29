import { createHash } from 'node:crypto'
import { copyFile, mkdir, writeFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const base = 'https://packages.siglum.org/releases/tl2026-0cc2592f50103429'
const manifestHash = 'ad16c58e79097e14a148a913adadca9797f6228b7468426ad18b032193f79198'
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function fetchVerified(path, expected) {
  if (!/^[a-f0-9]{64}$/.test(expected || '')) throw new Error('Missing pinned SHA-256: '+path)
  for(let attempt=0;attempt<3;attempt++){
    let response,bytes
    try {
      response=await fetch(`${base}/${path}`,{redirect:'error',signal:AbortSignal.timeout(25000)})
      if(!response.ok){
        const e=new Error(`Could not download Siglum runtime ${path}: HTTP ${response.status}`)
        e.permanent=response.status!==429&&response.status<500
        throw e
      }
      bytes=Buffer.from(await response.arrayBuffer())
    }catch(e){
      if(e.permanent||attempt===2)throw e
      await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))
      continue
    }
    if(sha256(bytes)!==expected)throw new Error('Invalid SHA-256 for Siglum runtime '+path)
    return bytes
  }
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
  const assets={}
  for(const name of ['worker.js','busytex.js','xzwasm.js']){const bytes=await readFile(destination+'/'+name);assets[name]={sha256:sha256(bytes),bytes:bytes.length}}
  await writeFile(destination+'/runtime-status.json',JSON.stringify({schema:1,release:base.split('/').at(-1),upstreamManifestSha256:manifestHash,assets},null,2)+'\n')
}
