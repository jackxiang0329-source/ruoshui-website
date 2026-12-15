import assert from 'node:assert/strict';
import {RELEASE,PREFIX,ASSETS,objectKey,validateOverlayReport,validateBrowserOverlayReport,localOverlayOrigin,bridgeReport} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {unifiedAssetResponse} from '../cloudflare-rh/src/unified-asset-route.mjs';
const objects=new Map(Object.keys(ASSETS).map(n=>[objectKey(n),{size:ASSETS[n].bytes,customMetadata:{sha256:ASSETS[n].sha256,release:RELEASE}}]));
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
console.log('PASS: fixed asset route allowlist, disabled state, HEAD, range, identity and readiness (mock R2, not actual remote bytes)');

const readiness=bridgeReport();
assert.equal(validateOverlayReport(readiness),'deployment');
const {runtime,...rest}=readiness;
const local={...rest,status:'candidate-not-compiled'};
assert.equal(validateOverlayReport(local,{allowLocalBuild:true}),'local-build');
assert.throws(()=>validateOverlayReport(local),/版本/);
for(const bad of [
 {...readiness,schema:2},{...readiness,kind:'other'},{...readiness,resourceRoot:'/other/'},
 {...local,runtime:'wrong'},{...local,runtime:null},{...rest},
 {...readiness,assets:{...readiness.assets,other:{}}},
 {...readiness,assets:{...readiness.assets,'texlive-rhmath-zh.data':{...ASSETS['texlive-rhmath-zh.data'],bytes:1}}},
 {...readiness,assets:{...readiness.assets,'texlive-rhmath-zh.js':{...ASSETS['texlive-rhmath-zh.js'],sha256:'0'.repeat(64)}}}
])assert.throws(()=>validateOverlayReport(bad,{allowLocalBuild:true}),/不匹配/);
console.log('PASS: unified local build and deployed readiness report contracts, invalid schema/version/asset rejection');

// Browser development exceptions are confined to exact loopback origins.
for(const origin of ['http://127.0.0.1:4173','http://localhost:8080','https://localhost','http://[::1]:4173']){
 assert.equal(localOverlayOrigin(origin),true,origin);
 assert.equal(validateBrowserOverlayReport(local,origin),'local-build');
 assert.equal(validateBrowserOverlayReport(readiness,origin),'deployment');
 assert.throws(()=>validateBrowserOverlayReport({...local,runtime:'wrong'},origin),/版本/);
}
for(const origin of ['https://rhmath.example','https://localhost.example','http://192.168.1.10:4173','http://127.0.0.2','http://localhost:4173/','http://localhost@rhmath.example','http://rhmath.example@localhost','http://2130706433','file:///tmp/bridge.html','null',null,undefined]){
 assert.equal(localOverlayOrigin(origin),false,String(origin));
 assert.throws(()=>validateBrowserOverlayReport(local,origin),/版本/);
 assert.equal(validateBrowserOverlayReport(readiness,origin),'deployment');
}
console.log('PASS: browser loopback-only local build metadata exception; other origins require exact release');
