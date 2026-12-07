import { hash as sha256, verifiedAsset, validDigest } from './latex-asset-cache.mjs'
import { copyFile, mkdir, writeFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import {latexRuntimeOrigin as base, latexRuntimeManifestSha256 as manifestHash} from '../src/services/latexRuntime.ts'
const cacheDir=process.env.RHMATH_LATEX_ASSET_CACHE||null;
const offline=process.env.RHMATH_LATEX_OFFLINE==='1'

async function fetchVerified(path, expected) {
 return verifiedAsset({digest:expected,cacheDir,offline,download:async()=>{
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
    return bytes
  }
  throw Error('Unable to download '+path)
 }})
}

// Rewrite only the single literal in the hash-verified upstream module.
// Do not loosen document CSP or fetch arbitrary data: URLs.
export function externalizeXzWasm(source){
 const js=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(source);
 const pattern=/(['"])data:application\/wasm;base64,([A-Za-z0-9+/]+={0,2})\1/g;
 const matches=[...js.matchAll(pattern)];
 if(matches.length!==1||js.includes('/static/latex/xzwasm.wasm'))throw Error('Expected exactly one embedded XZ WASM literal and no existing local path');
 const [literal,quote,encoded]=matches[0],wasm=Buffer.from(encoded,'base64');
 if(wasm.length>25*1024*1024||wasm.toString('base64')!==encoded||!WebAssembly.validate(wasm))throw Error('Invalid embedded XZ WASM');
 const output=js.replace(literal,quote+'/static/latex/xzwasm.wasm'+quote);
 if(output.includes('data:application/wasm;base64,'))throw Error('Unexpected remaining embedded WASM URI');
 return {js:output,wasm};
}
// Only call on a manifest whose original bytes already passed the pinned digest.
export function upstreamWasmDigest(manifest){
 const digest=manifest?.files?.['wasm/busytex.wasm']?.sha256;
 if(digest===undefined)return null;
 if(!validDigest(digest))throw Error('Invalid upstream WASM SHA-256');
 return digest;
}
export async function stageLatex(destination) {
  const manifest = JSON.parse(await fetchVerified('runtime.json', manifestHash))
  const upstreamWasmSha256=upstreamWasmDigest(manifest);
  const paths=['wasm/busytex.js','xzwasm.js'];
  const resources=await Promise.all(paths.map(path=>fetchVerified(path,manifest.files?.[path]?.sha256)));
  await mkdir(destination, { recursive: true });
  await copyFile(fileURLToPath(import.meta.resolve('@siglum/engine/worker')),`${destination}/worker.js`);
  const xz=externalizeXzWasm(resources[1]);
  await writeFile(destination+'/busytex.js',resources[0]);
  await writeFile(destination+'/xzwasm.js',xz.js);
  await writeFile(destination+'/xzwasm.wasm',xz.wasm);
  const upstreamXzSha256=sha256(resources[1]);
  const assets={}
  for(const name of ['worker.js','busytex.js','xzwasm.js','xzwasm.wasm']){const bytes=await readFile(destination+'/'+name);assets[name]={sha256:sha256(bytes),bytes:bytes.length}}
  await writeFile(destination+'/runtime-status.json',JSON.stringify({schema:1,release:base.split('/').at(-1),upstreamManifestSha256:manifestHash,upstreamWasmSha256,xzTransform:{kind:'same-origin-wasm-v1',upstreamSha256:upstreamXzSha256},assets},null,2)+'\n')
}
