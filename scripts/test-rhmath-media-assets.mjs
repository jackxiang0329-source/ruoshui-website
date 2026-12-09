import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MEDIA_PREFIX,MEDIA_RELEASE,MEDIA_FILES,mediaPins,mediaObjectKey,mediaAssetResponse} from '../cloudflare-rh/src/media-asset-route.mjs';
const fixtures=Object.fromEntries(MEDIA_FILES.map(n=>[n,new TextEncoder().encode('synthetic:'+n)]));
const assets=Object.fromEntries(MEDIA_FILES.map(n=>[n,{bytes:fixtures[n].length,sha256:createHash('sha256').update(fixtures[n]).digest('hex')}]));
const pin=JSON.stringify({release:MEDIA_RELEASE,assets});
let heads=0,gets=0,missing=null,corrupt=null,unavailable=false;
const nameOf=key=>MEDIA_FILES.find(n=>mediaObjectKey(n,assets[n])===key);
function object(key,stream){if(unavailable)throw Error('internal-private-detail');const n=nameOf(key);assert.ok(n);if(n===missing)return null;const p=assets[n];return {size:p.bytes,customMetadata:{release:MEDIA_RELEASE,sha256:n===corrupt?'0'.repeat(64):p.sha256},...(stream?{body:new Response(fixtures[n]).body}:{})}}
const bucket={head:async k=>{heads++;return object(k,false)},get:async k=>{gets++;return object(k,true)}};
const env={RHMATH_MEDIA_ENGINE_ENABLED:'1',RHMATH_MEDIA_ENGINE_PINS:pin,RHMATH_MEDIA_ENGINE_ASSETS:bucket};
const request=(name,method='GET',headers={})=>new Request('https://rhmath.pages.dev'+MEDIA_PREFIX+name,{method,headers});
const call=(name,method='GET',e=env,headers={})=>mediaAssetResponse(request(name,method,headers),e);
assert.equal(mediaPins(pin)['wrapper/index.js'].sha256,assets['wrapper/index.js'].sha256);
for(const x of ['',null,'{}',JSON.stringify({release:'bad',assets}),JSON.stringify({release:MEDIA_RELEASE,assets:{...assets,extra:{}}}),JSON.stringify({release:MEDIA_RELEASE,assets:{...assets,'core/ffmpeg-core.wasm':{bytes:100*1024*1024,sha256:'a'.repeat(64)}}})])assert.equal(mediaPins(x),null);
assert.equal(await mediaAssetResponse(new Request('https://rhmath.pages.dev/api/media/config'),env),null);
assert.equal((await call('manifest.json','GET',{})).status,503);
assert.equal((await call('manifest.json','GET',{...env,RHMATH_MEDIA_ENGINE_ENABLED:'0'})).status,503);
assert.equal((await call('manifest.json','GET',{...env,RHMATH_MEDIA_ENGINE_PINS:'bad'})).status,503);
for(const n of ['secret','wrapper/unknown.js','wrapper%2Findex.js','wrapper/index.js?x=1','core/ffmpeg-core.wasm/'])assert.equal((await call(n)).status,404);
assert.equal((await call('wrapper/index.js','PUT')).status,405);assert.equal(heads+gets,0);
let r=await call('manifest.json');assert.equal(r.status,200);assert.equal(heads,MEDIA_FILES.length);assert.equal(gets,0);assert.equal((await r.json()).enabled,true);assert.equal(r.headers.get('Cache-Control'),'no-store');
for(const n of MEDIA_FILES){r=await call(n);assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),n.endsWith('.wasm')?'application/wasm':'application/javascript; charset=utf-8');assert.equal(r.headers.get('Content-Length'),String(assets[n].bytes));assert.equal(r.headers.get('Cross-Origin-Resource-Policy'),'same-origin');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),fixtures[n])}
assert.equal(gets,MEDIA_FILES.length);r=await call('core/ffmpeg-core.wasm','HEAD');assert.equal(r.status,200);assert.equal(await r.text(),'');assert.equal(gets,MEDIA_FILES.length);
r=await call('core/ffmpeg-core.wasm','GET',env,{Range:'bytes=0-1'});assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),fixtures['core/ffmpeg-core.wasm']);
missing='wrapper/worker.js';assert.equal((await call('manifest.json')).status,503);assert.equal((await call(missing)).status,503);missing=null;
corrupt='core/ffmpeg-core.wasm';assert.equal((await call('manifest.json')).status,503);assert.equal((await call(corrupt)).status,503);corrupt=null;
unavailable=true;r=await call('wrapper/index.js');assert.equal(r.status,503);assert.equal(await r.text(),'');assert.equal(r.headers.get('Cache-Control'),'no-store');
console.log('媒体资源路由：9 项固定资源、关闭零读取、身份校验、流式 GET/HEAD、异常隔离通过（模拟 R2）');
