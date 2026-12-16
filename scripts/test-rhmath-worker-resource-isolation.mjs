// Restores the old cross-resource contract using current Worker dispatch.
// Synthetic R2 bindings only; never access a production account or external service.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import worker from '../cloudflare-rh/src/worker.js';
import {PREFIX,RELEASE,ASSETS,objectKey} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
import {MEDIA_PREFIX,MEDIA_RELEASE,MEDIA_FILES,mediaObjectKey} from '../cloudflare-rh/src/media-asset-route.mjs';
import {ASR_PREFIX} from '../cloudflare-rh/public/toolbox/media-asr-contract.js';

const calls=[];
const clear=()=>{calls.length=0};
const exact=expected=>assert.deepEqual(calls,expected);
const body=new TextEncoder().encode('synthetic media isolation fixture');
const pin={bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
const latexName='busytex.wasm',mediaName='core/ffmpeg-core.wasm';
const latexMeta={size:ASSETS[latexName].bytes,customMetadata:{sha256:ASSETS[latexName].sha256,release:RELEASE},httpMetadata:{contentType:'application/wasm'}};
const mediaMeta={size:pin.bytes,customMetadata:{sha256:pin.sha256,release:MEDIA_RELEASE}};
const bucket=(label,key,meta)=>({
 async head(k){calls.push(label+':head');assert.equal(k,key);return meta},
 async get(k){calls.push(label+':get');assert.equal(k,key);return {...meta,body:new Response(body).body}}
});
const trap=label=>Object.fromEntries(['head','get','put','delete','list'].map(method=>[method,async()=>{calls.push(label+':'+method);throw Error('unexpected access')}]));
const latex={RHMATH_BUSYTEXT_RELEASE:RELEASE,RHMATH_BUSYTEXT_ASSETS:bucket('latex',objectKey(latexName),latexMeta)};
const media={RHMATH_MEDIA_ENGINE_ENABLED:'1',RHMATH_MEDIA_ENGINE_PINS:JSON.stringify({release:MEDIA_RELEASE,assets:Object.fromEntries(MEDIA_FILES.map(n=>[n,pin]))}),RHMATH_MEDIA_ENGINE_ASSETS:bucket('media',mediaObjectKey(mediaName,pin),mediaMeta)};
const inactive={RHMATH_ASR_ENGINE_ASSETS:trap('asr'),MDNICE_PRIVATE_BUCKET:trap('private'),MDNICE_PUBLIC_IMAGES:trap('images')};
const send=(path,env={},method='GET')=>worker.fetch(new Request('https://rhmath.pages.dev'+path,{method}),{...inactive,ASSETS:{fetch:async r=>{calls.push('static');return new Response(new URL(r.url).pathname)}},...env},{});
const l=PREFIX+latexName,m=MEDIA_PREFIX+mediaName,asr=ASR_PREFIX+'manifest.json';
for(const path of [l,m,asr,'/api/mdnice/v1/library'])assert.equal((await send(path)).status,503);
exact([]);
for(const [env,path] of [[latex,m],[media,l]]){assert.equal((await send(path,env,'HEAD')).status,503);exact([])}
const both={...latex,...media};
for(const path of [PREFIX+'private.dat',MEDIA_PREFIX+'private.dat',l+'?x=1',m+'?x=1'])assert.equal((await send(path,both)).status,404);
for(const path of [l,m])assert.equal((await send(path,both,'POST')).status,405);
exact([]);
const h=await send(l,both,'HEAD');
assert.equal(h.status,200);assert.equal(h.body,null);assert.equal(h.headers.get('Content-Length'),String(latexMeta.size));exact(['latex:head']);clear();
const f=await send(m,both);
assert.equal(f.status,200);assert.deepEqual(new Uint8Array(await f.arrayBuffer()),body);exact(['media:get']);clear();
assert.equal((await send(asr,both)).status,503);
assert.equal((await send('/api/mdnice/v1/library',both)).status,503);
assert.deepEqual(await (await send('/api/media/config',both)).json(),{enabled:false,accessRequired:true});
exact([]);
const privateEnv={...both,MDNICE_SYNC_ENABLED:'1',MDNICE_SYNC_TOKEN_SHA256:'0'.repeat(64),MDNICE_SYNC_LIMIT:{limit:async()=>{calls.push('private:limit');return {success:true}}}};
assert.equal((await send('/api/mdnice/v1/library',privateEnv)).status,401);exact(['private:limit']);clear();
assert.equal((await send('/api/mdnice/v1/library?x=1',privateEnv)).status,403);exact([]);
assert.equal((await send('/api/mdnice/v1/library',{...privateEnv,RUOSHUI_API_GATE:'1'})).status,503);exact([]);
assert.equal(await (await send('/toolbox/mdnice.html',both)).text(),'/toolbox/mdnice.html');exact(['static']);
console.log('PASS: full Worker dispatch; public LaTeX/media/ASR and private Markdown namespaces isolated (synthetic bindings, no network)');
