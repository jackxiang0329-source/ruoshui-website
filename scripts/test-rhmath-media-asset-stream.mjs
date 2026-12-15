import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,truncate,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MEDIA_FILES,MEDIA_PREFIX,mediaAssetResponse} from '../cloudflare-rh/src/media-asset-route.mjs';
import {fileMediaFixture} from './rhmath-media-test-assets.mjs';
const root=await mkdtemp(join(tmpdir(),'rhmath-asset-stream-'));
try{
 await mkdir(join(root,'wrapper'));await mkdir(join(root,'core'));
 for(const n of MEDIA_FILES)await writeFile(join(root,n),'fixture:'+n);
 const wasm='core/ffmpeg-core.wasm',bytes=26*1024*1024;
 await truncate(join(root,wasm),bytes);
 await writeFile(join(root,'manifest.json'),JSON.stringify({enabled:true,wrapper:'0.12.15',core:'0.12.10',wasmBytes:bytes}));
 const {env,plan,counts}=await fileMediaFixture(root);
 const request=(name,method='GET')=>new Request('https://rhmath.pages.dev'+MEDIA_PREFIX+name,{method});
 const call=(name,method='GET',e=env)=>mediaAssetResponse(request(name,method),e);
 assert.equal((await call('manifest.json','GET',{})).status,503);assert.deepEqual(counts,{head:0,get:0});
 const manifest=await call('manifest.json');assert.equal(manifest.status,200);assert.equal((await manifest.json()).wasmBytes,bytes);assert.equal(counts.head,9);
 for(const p of plan.objects){
  const head=await call(p.name,'HEAD');assert.equal(head.status,200);assert.equal(head.headers.get('Content-Length'),String(p.bytes));assert.equal(head.body,null);
  const r=await call(p.name);assert.equal(r.status,200);assert.equal(r.headers.get('ETag'),'"'+p.sha256+'"');
  const hash=createHash('sha256');let length=0,chunks=0;
  for await(const chunk of r.body){length+=chunk.length;chunks++;hash.update(chunk)}
  assert.equal(length,p.bytes);assert.equal(hash.digest('hex'),p.sha256);if(p.name===wasm)assert.ok(chunks>1);
 }
 assert.equal(counts.get,9);
 await truncate(join(root,wasm),bytes-1);assert.equal((await call(wasm)).status,503);assert.equal((await call('manifest.json')).status,503);
 console.log('文件流模拟 R2：九项真实字节 SHA-256、26 MiB 多块流式传输、HEAD 和缺失/长度保护通过（合成资源，不是 WASM 执行）');
}finally{await rm(root,{recursive:true,force:true})}
