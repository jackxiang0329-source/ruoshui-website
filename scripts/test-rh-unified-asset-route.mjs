import assert from 'node:assert/strict';
import {RELEASE,PREFIX,ASSETS,objectKey,CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_ASSETS,capacityPreviewObjectKey,capacityPreviewReport,validateBridgeReport,CAPACITY_PRODUCTION_RELEASE,CAPACITY_PRODUCTION_PREFIX,CAPACITY_PRODUCTION_ASSETS,capacityProductionObjectKey,capacityProductionReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {unifiedAssetResponse,capacityPreviewAssetResponse,configuredAssetResponse,capacityProductionAssetResponse} from '../cloudflare-rh/src/unified-asset-route.mjs';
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

// Candidate profile has a separate namespace for every fixed object, including unchanged files.
assert.equal(Object.keys(ASSETS).length,15);
assert.equal(Object.keys(CAPACITY_PREVIEW_ASSETS).length,16);
assert.equal(Object.values(CAPACITY_PREVIEW_ASSETS).reduce((n,p)=>n+p.bytes,0),854861787);
assert.equal(CAPACITY_PREVIEW_RELEASE,'texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v2');
assert.equal(Object.hasOwn(ASSETS,'busytex_biber.js'),false);
assert.deepEqual(CAPACITY_PREVIEW_ASSETS['busytex_biber.js'],{bytes:3688,sha256:'e1a3ff55a120e392d3a7ef27f1bff1978c7a9d5978999296e39e1cfeac01d923'});
for(const name of Object.keys(ASSETS)){
 assert.notEqual(capacityPreviewObjectKey(name),objectKey(name));
 assert.equal(CAPACITY_PREVIEW_ASSETS[name]===ASSETS[name],!['busytex.js','busytex.wasm'].includes(name));
}
assert.throws(()=>capacityPreviewObjectKey('constructor'));
assert.throws(()=>validateBridgeReport(capacityPreviewReport()));
assert.equal(validateBridgeReport(capacityPreviewReport(),CAPACITY_PREVIEW_ASSETS,CAPACITY_PREVIEW_RELEASE),'fixed-runtime');
const previewOrigin='https://abc123.rhmath.pages.dev';
const candidateObjects=new Map(Object.keys(CAPACITY_PREVIEW_ASSETS).map(n=>[capacityPreviewObjectKey(n),{size:CAPACITY_PREVIEW_ASSETS[n].bytes,customMetadata:{sha256:CAPACITY_PREVIEW_ASSETS[n].sha256,release:CAPACITY_PREVIEW_RELEASE},httpMetadata:{contentType:mime(n)}}]));
let previewReads=0;
const previewBucket={head:async key=>{previewReads++;return candidateObjects.get(key)},get:async(key,options)=>{previewReads++;const o=candidateObjects.get(key);return o&&{...o,range:options.range,body:new ReadableStream({start(c){c.enqueue(Uint8Array.of(0,97,115,109));c.close()}})}}};
const previewEnv={...env,RHMATH_BUSYTEXT_PREVIEW_ORIGIN:previewOrigin,RHMATH_BUSYTEXT_PREVIEW_RELEASE:CAPACITY_PREVIEW_RELEASE,RHMATH_BUSYTEXT_PREVIEW_ASSETS:previewBucket};
const previewReq=(name,init={},origin=previewOrigin)=>new Request(origin+PREFIX+name,init);
for(const [origin,configuration] of [
 ['https://rhmath.pages.dev',previewEnv],
 ['https://other.rhmath.pages.dev',previewEnv],
 [previewOrigin,{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_ORIGIN:'https://rhmath.pages.dev'}],
 [previewOrigin,{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_ORIGIN:'https://abc123.rhmath.pages.dev.evil.example'}],
 [previewOrigin,{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_ASSETS:bucket}],
 [previewOrigin,{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_RELEASE:RELEASE}]
]){
 const before=previewReads;assert.equal((await capacityPreviewAssetResponse(previewReq('busytex.wasm',{},origin),configuration)).status,503);assert.equal(previewReads,before);
}
assert.equal((await unifiedAssetResponse(previewReq('busytex.wasm'),{...env,RHMATH_BUSYTEXT_RELEASE:CAPACITY_PREVIEW_RELEASE})).status,503);
const previewManifest=await capacityPreviewAssetResponse(previewReq('rhmath-chinese-overlay.json'),previewEnv);
assert.equal(previewManifest.status,200);assert.deepEqual(await previewManifest.json(),capacityPreviewReport());
const previewHead=await capacityPreviewAssetResponse(previewReq('busytex.wasm',{method:'HEAD'}),previewEnv);
assert.equal(previewHead.status,200);assert.equal(previewHead.headers.get('Content-Length'),String(CAPACITY_PREVIEW_ASSETS['busytex.wasm'].bytes));
assert.equal(previewHead.headers.get('ETag'),'"'+CAPACITY_PREVIEW_ASSETS['busytex.wasm'].sha256+'"');
const candidateKey=capacityPreviewObjectKey('busytex.wasm'),candidateOriginal=candidateObjects.get(candidateKey);
candidateObjects.set(candidateKey,original);
assert.equal((await capacityPreviewAssetResponse(previewReq('busytex.wasm'),previewEnv)).status,503);
assert.equal((await capacityPreviewAssetResponse(previewReq('rhmath-chinese-overlay.json'),previewEnv)).status,503);
candidateObjects.set(candidateKey,candidateOriginal);
assert.equal((await unifiedAssetResponse(req('busytex.wasm'),env)).headers.get('ETag'),'"'+ASSETS['busytex.wasm'].sha256+'"');
console.log('PASS: separate candidate profile, exact preview origin, independent binding, mixed-version refusal (mock R2; preview entrypoint not deployed)');

assert.equal((await configuredAssetResponse(previewReq('busytex.wasm',{method:'HEAD'}),previewEnv)).headers.get('ETag'),'"'+CAPACITY_PREVIEW_ASSETS['busytex.wasm'].sha256+'"');
assert.equal((await configuredAssetResponse(previewReq('busytex.wasm',{method:'HEAD'}),{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_RELEASE:RELEASE})).status,503);
assert.equal((await configuredAssetResponse(previewReq('busytex.wasm',{method:'HEAD'},'https://rhmath.pages.dev'),{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_ORIGIN:'https://rhmath.pages.dev'})).headers.get('ETag'),'"'+ASSETS['busytex.wasm'].sha256+'"');

// V2's worker imports the bibliography wrapper during initialization.
const wrapper='busytex_biber.js',wrapperKey=capacityPreviewObjectKey(wrapper);
const wrapperObject=candidateObjects.get(wrapperKey),wrapperTag='"'+CAPACITY_PREVIEW_ASSETS[wrapper].sha256+'"';
const wrapperSend=(init={})=>configuredAssetResponse(previewReq(wrapper,init),previewEnv);
const baseReads=reads;
assert.equal((await unifiedAssetResponse(req(wrapper),env)).status,404);
assert.equal((await configuredAssetResponse(previewReq(wrapper,{},'https://rhmath.pages.dev'),previewEnv)).status,404);
assert.equal(reads,baseReads);
const wrapperHead=await wrapperSend({method:'HEAD'});
assert.equal(wrapperHead.status,200);
assert.equal(wrapperHead.headers.get('Content-Type'),'application/javascript');
assert.equal(wrapperHead.headers.get('Content-Length'),'3688');
assert.equal(wrapperHead.headers.get('ETag'),wrapperTag);
const wrapperFull=await wrapperSend();
assert.equal(wrapperFull.status,200);
assert.equal(wrapperFull.headers.get('Content-Length'),'3688');
await wrapperFull.body.cancel();
for(const [range,contentRange,length] of [['bytes=0-3','bytes 0-3/3688','4'],['bytes=-4','bytes 3684-3687/3688','4'],['bytes=3686-9999','bytes 3686-3687/3688','2']]){
 const response=await wrapperSend({headers:{Range:range,'If-Range':wrapperTag}});
 assert.equal(response.status,206);
 assert.equal(response.headers.get('Content-Range'),contentRange);
 assert.equal(response.headers.get('Content-Length'),length);
 await response.body.cancel();
}
const wrongTag=await wrapperSend({headers:{Range:'bytes=0-3','If-Range':'"wrong"'}});
assert.equal(wrongTag.status,200);
assert.equal(wrongTag.headers.get('Content-Range'),null);
await wrongTag.body.cancel();
assert.equal((await wrapperSend({headers:{Range:'bytes=3688-'}})).status,416);
candidateObjects.delete(wrapperKey);
assert.equal((await wrapperSend()).status,503);
assert.equal((await configuredAssetResponse(previewReq('rhmath-chinese-overlay.json'),previewEnv)).status,503);
candidateObjects.set(wrapperKey,{...wrapperObject,customMetadata:{...wrapperObject.customMetadata,release:'texlyre-busytex-assets-v1.4.1-rhmath-zh-capacity1g-exp-v1'}});
assert.equal((await wrapperSend({method:'HEAD'})).status,503);
candidateObjects.set(wrapperKey,wrapperObject);
let rangeCancelled=false;
const badRangeBucket={...previewBucket,get:async()=>({...wrapperObject,range:{offset:1,length:4},body:new ReadableStream({cancel(){rangeCancelled=true}})})};
assert.equal((await configuredAssetResponse(previewReq(wrapper,{headers:{Range:'bytes=0-3'}}),{...previewEnv,RHMATH_BUSYTEXT_PREVIEW_ASSETS:badRangeBucket})).status,503);
assert.equal(rangeCancelled,true);
assert.equal((await configuredAssetResponse(previewReq('rhmath-chinese-overlay.json'),previewEnv)).status,200);
console.log('PASS: v2 wrapper fixed identity, production exclusion, HTTP HEAD/GET/Range, missing object and range drift (mock R2)');

const releaseObjects=new Map(Object.keys(CAPACITY_PRODUCTION_ASSETS).map(n=>[capacityProductionObjectKey(n),{size:CAPACITY_PRODUCTION_ASSETS[n].bytes,customMetadata:{sha256:CAPACITY_PRODUCTION_ASSETS[n].sha256,release:CAPACITY_PRODUCTION_RELEASE},httpMetadata:{contentType:mime(n)}}]));
let releaseReads=0;
const releaseBucket={head:async key=>{releaseReads++;return releaseObjects.get(key)},get:async(key,options)=>{releaseReads++;const o=releaseObjects.get(key);return o&&{...o,range:options.range,body:new ReadableStream({start(c){c.enqueue(Uint8Array.of(0,97,115,109));c.close()}})}}};
const releaseEnv={...env,RHMATH_BUSYTEXT_ASSETS:releaseBucket,RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE:CAPACITY_PRODUCTION_RELEASE,RHMATH_BUSYTEXT_PREVIEW_ASSETS:previewBucket};
const releaseReq=(name,init={},origin='https://rhmath.pages.dev')=>new Request(origin+CAPACITY_PRODUCTION_PREFIX+name,init);
assert.equal(CAPACITY_PRODUCTION_ASSETS,CAPACITY_PREVIEW_ASSETS);
for(const name of Object.keys(CAPACITY_PRODUCTION_ASSETS)){
 assert.notEqual(capacityProductionObjectKey(name),capacityPreviewObjectKey(name));
 if(Object.hasOwn(ASSETS,name))assert.notEqual(capacityProductionObjectKey(name),objectKey(name));
}
assert.throws(()=>capacityProductionObjectKey('constructor'));
assert.equal(await capacityProductionAssetResponse(req('busytex.wasm'),releaseEnv),null);
for(const [origin,configuration] of [
 [previewOrigin,releaseEnv],['https://rhmath.pages.dev.evil.example',releaseEnv],
 ['https://rhmath.pages.dev',{...releaseEnv,RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE:undefined}],
 ['https://rhmath.pages.dev',{...releaseEnv,RHMATH_BUSYTEXT_PRODUCTION_CANDIDATE_RELEASE:CAPACITY_PREVIEW_RELEASE}],
 ['https://rhmath.pages.dev',{...releaseEnv,RHMATH_BUSYTEXT_ASSETS:previewBucket}]
]){
 const before=releaseReads;
 assert.equal((await capacityProductionAssetResponse(releaseReq('busytex.wasm',{},origin),configuration)).status,503);
 assert.equal(releaseReads,before);
}
// Existing production dispatcher must NOT activate the proposed route.
assert.equal((await configuredAssetResponse(releaseReq('busytex.wasm'),releaseEnv)).status,404);
assert.equal(releaseReads,0);
const sendRelease=(name,init)=>capacityProductionAssetResponse(releaseReq(name,init),releaseEnv);
assert.deepEqual(await (await sendRelease('rhmath-chinese-overlay.json')).json(),capacityProductionReport());
assert.throws(()=>validateBridgeReport(capacityProductionReport()));
assert.throws(()=>validateBridgeReport(capacityProductionReport(),CAPACITY_PREVIEW_ASSETS,CAPACITY_PREVIEW_RELEASE));
assert.equal(validateBridgeReport(capacityProductionReport(),CAPACITY_PRODUCTION_ASSETS,CAPACITY_PRODUCTION_RELEASE),'fixed-runtime');
const releaseHead=await sendRelease(wrapper,{method:'HEAD'});
assert.equal(releaseHead.status,200);assert.equal(releaseHead.headers.get('Content-Length'),'3688');
const releaseRange=await sendRelease(wrapper,{headers:{Range:'bytes=0-3','If-Range':wrapperTag}});
assert.equal(releaseRange.status,206);assert.equal(releaseRange.headers.get('Content-Range'),'bytes 0-3/3688');await releaseRange.body.cancel();
const releaseKey=capacityProductionObjectKey(wrapper),releaseOriginal=releaseObjects.get(releaseKey);
releaseObjects.set(releaseKey,wrapperObject);
assert.equal((await sendRelease(wrapper)).status,503);
assert.equal((await sendRelease('rhmath-chinese-overlay.json')).status,503);
releaseObjects.set(releaseKey,releaseOriginal);
assert.equal((await sendRelease('private.dat')).status,404);
assert.equal((await sendRelease(wrapper,{method:'POST',body:'x'})).status,405);
console.log('PASS: dormant production versioned route, immutable namespaces, origin and activation refusal, HEAD/Range and mixed metadata (mock R2; no public mount)');
