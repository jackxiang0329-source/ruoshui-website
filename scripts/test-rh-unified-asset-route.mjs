import assert from 'node:assert/strict';
import {RELEASE,PREFIX,ASSETS,objectKey} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {unifiedAssetResponse} from '../cloudflare-rh/src/unified-asset-route.mjs';
const mime=n=>n.endsWith('.js')?'application/javascript':n.endsWith('.wasm')?'application/wasm':'application/octet-stream';
const objects=new Map(Object.keys(ASSETS).map(n=>[objectKey(n),{size:ASSETS[n].bytes,customMetadata:{sha256:ASSETS[n].sha256,release:RELEASE},httpMetadata:{contentType:mime(n)}}]));
let reads=0;
const bucket={head:async key=>objects.get(key),get:async(key,options)=>{reads++;const o=objects.get(key);return o&&{...o,range:options.range,body:new ReadableStream({start(c){c.enqueue(Uint8Array.of(0,97,115,109));c.close()}})}}};
const env={RHMATH_BUSYTEXT_ASSETS:bucket,RHMATH_BUSYTEXT_RELEASE:RELEASE};
const req=(name,init={})=>new Request('https://rhmath.example'+PREFIX+name,init);
const send=(name,init)=>unifiedAssetResponse(req(name,init),env);
assert.equal((await unifiedAssetResponse(req('busytex.wasm'),{})).status,503);
for(const n of ['../../secret','private.dat','constructor','busytex.wasm?x=1','%62usytex.wasm']){const r=await send(n);assert.ok(!r||r.status===404)}
assert.equal((await send('busytex.wasm',{method:'POST',body:'private'})).status,405);
assert.equal(reads,0);
const report=await (await send('rhmath-chinese-overlay.json')).json();assert.equal(report.runtime,RELEASE);
const h=await send('busytex.wasm',{method:'HEAD'});assert.equal(h.status,200);assert.equal(h.headers.get('Content-Length'),String(ASSETS['busytex.wasm'].bytes));assert.equal(h.headers.get('Content-Type'),'application/wasm');assert.equal(reads,0);
const full=await send('busytex.wasm');assert.equal(full.status,200);assert.equal(full.headers.get('Cross-Origin-Resource-Policy'),'same-origin');await full.body.cancel();
for(const [value,expected] of [['bytes=0-3','bytes 0-3/'],['bytes=-4','bytes '+(ASSETS['busytex.wasm'].bytes-4)+'-'],['bytes=1-','bytes 1-']]){
 const res=await send('busytex.wasm',{headers:{Range:value}});assert.equal(res.status,206);assert.ok(res.headers.get('Content-Range').startsWith(expected));await res.body.cancel();
}
for(const value of ['bytes=0-1,5-6','bytes=4-2','bytes=-0','bytes=999999999-','items=0-1'])assert.equal((await send('busytex.wasm',{headers:{Range:value}})).status,416);
const key=objectKey('busytex.wasm'),original=objects.get(key);objects.set(key,{...original,customMetadata:{sha256:'0'.repeat(64),release:RELEASE}});
assert.equal((await send('busytex.wasm')).status,503);assert.equal((await send('rhmath-chinese-overlay.json')).status,503);objects.set(key,original);
// Reject bad stored HTTP metadata before returning readiness, HEAD or GET.
for(const bad of [
 {...original,httpMetadata:undefined},
 {...original,httpMetadata:{contentType:'text/plain'}},
 {...original,httpMetadata:{contentType:'application/wasm',contentEncoding:'gzip'}},
 {...original,customMetadata:{...original.customMetadata,unexpected:'value'}}
]){
 objects.set(key,bad);
 const before=reads;
 assert.equal((await send('rhmath-chinese-overlay.json')).status,503);
 assert.equal((await send('busytex.wasm',{method:'HEAD'})).status,503);
 assert.equal((await send('busytex.wasm')).status,503);
 assert.equal(reads,before);
}
objects.set(key,{...original,httpMetadata:{contentType:'application/wasm',contentEncoding:'identity'}});
assert.equal((await send('busytex.wasm',{method:'HEAD'})).status,200);
objects.set(key,original);
// Object metadata can change between HEAD and GET; fail closed and cancel the stream.
let cancelled=false;
const inconsistent={...bucket,get:async()=>({...original,httpMetadata:{contentType:'application/wasm',contentEncoding:'gzip'},body:new ReadableStream({cancel(){cancelled=true}})})};
assert.equal((await unifiedAssetResponse(req('busytex.wasm'),{...env,RHMATH_BUSYTEXT_ASSETS:inconsistent})).status,503);
assert.equal(cancelled,true);
console.log('PASS: fixed asset route allowlist, disabled state, HEAD, range, identity, stored HTTP metadata and readiness (mock R2, not actual remote bytes)');
