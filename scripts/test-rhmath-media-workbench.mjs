import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validMediaManifest,MEDIA_RUNTIME} from '../cloudflare-rh/public/toolbox/media-local-core.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manifest={enabled:true,release:'ffmpeg-0.12.15-core-0.12.10',wrapper:'0.12.15',core:'0.12.10',wasmBytes:32000000};
assert.equal(validMediaManifest(manifest),true);
for(const invalid of [null,{}, {...manifest,enabled:false},{...manifest,enabled:'true'},{...manifest,release:undefined},{...manifest,release:'other'},{...manifest,wrapper:'latest'},{...manifest,core:'latest'},{...manifest,wasmBytes:0},{...manifest,wasmBytes:1.5},{...manifest,wasmBytes:64*1024*1024+1}])assert.equal(validMediaManifest(invalid),false);
const page=read('cloudflare-rh/public/toolbox/media-local.html');
const js=read('cloudflare-rh/public/toolbox/media-local.js');
const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
assert.equal(ids.length,new Set(ids).size);
for(const match of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(match[1]),match[1]);
assert.ok(page.includes('id="run" type="submit" disabled'));
assert.ok(page.includes('src="/toolbox/media-local.js"'));
assert.ok(!page.includes('/toolbox/media.html'));
assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|XMLHttpRequest|innerHTML)\b/.test(js));
for(const path of ['cloudflare-rh/public/research-hub.html','cloudflare-rh/public/toolbox/index.html','cloudflare-rh/public/toolbox/media-subtitles.html','scripts/rhmath-research-hub.mjs'])assert.ok(read(path).includes('href="/toolbox/media-local.html"'),path);
assert.ok(read('cloudflare-rh/src/worker.js').includes('if(p.startsWith(MEDIA_PREFIX))return mediaAssetResponse(request,env);'));
assert.ok(JSON.parse(read('cloudflare-rh/wrangler.jsonc')).assets.run_worker_first.includes('/static/media-engine/*'));
assert.ok(read('scripts/build-rh.mjs').includes("'/static/media-engine/*'"));
class Element{
 constructor(){this.listeners={};this.attributes=new Map();this.disabled=false;this.hidden=false;this.value='mp4';this.textContent='';this.files=[]}
 addEventListener(event,fn){this.listeners[event]=fn}
 setAttribute(name,value){this.attributes.set(name,String(value))}
 getAttribute(name){return this.attributes.get(name)??null}
 removeAttribute(name){this.attributes.delete(name)}
 reset(){}
}
for(const [i,response,allowed] of [[0,{ok:false,json:async()=>manifest},false],[1,{ok:true,json:async()=>({...manifest,release:'wrong'})},false],[2,{ok:true,json:async()=>manifest},true],[3,null,false]]){
 const elements=new Map(ids.map(id=>[id,new Element()]));
 let requests=0;
 globalThis.document={getElementById:id=>elements.get(id)};
 globalThis.addEventListener=()=>{};
 globalThis.fetch=async(url,options)=>{requests++;assert.equal(url,MEDIA_RUNTIME+'manifest.json');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');if(!response)throw Error('network');return response};
 await import('../cloudflare-rh/public/toolbox/media-local.js?workbench-test='+i);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(elements.get('run').disabled,!allowed);
 assert.equal(elements.get('cancel').disabled,true);
 assert.equal(elements.get('localForm').getAttribute('aria-busy'),'false');
 for(const id of ['file','operation'])assert.equal(elements.get(id).disabled,false,id);
 for(const id of ['start','duration','quality'])assert.equal(elements.get(id).disabled,true,id);
 assert.equal(requests,1);
 if(!allowed){await elements.get('localForm').listeners.submit({preventDefault(){}});assert.equal(requests,1)}
}
console.log('RHMath 本地媒体入口、资源清单、路由与禁用交互通过（模拟 DOM 和 manifest 响应；非 WASM 运行）');
