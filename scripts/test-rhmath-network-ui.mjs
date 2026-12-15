import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('cloudflare-rh/public/network-lab.html'),js=read('cloudflare-rh/public/network-lab.js');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);
for(const id of ['consent','intel','rdap']){
 const tag=html.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))?.[0];assert.ok(tag);assert.ok(!/\bchecked\b/.test(tag));
}
for(const path of ['cloudflare-rh/public/research-hub.html','cloudflare-rh/public/toolbox/index.html','scripts/rhmath-research-hub.mjs'])assert.ok(read(path).includes('href="/network-lab.html"'));
assert.ok(read('cloudflare-rh/src/worker.js').includes("return networkLab(request,env)"));
assert.ok(read('cloudflare-rh/public/_headers').includes('img-src https://*.bash.ws'));
assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|innerHTML)\b/.test(js));
class Element{
 constructor(){this.handlers={};this.children=[];this.textContent='';this.checked=false;this.disabled=false;this.value=''}
 addEventListener(name,fn){this.handlers[name]=fn}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(){this.children=[]}
}
const nodes=new Map(ids.map(id=>[id,new Element()]));
nodes.get('mode').value='quick';
const requests=[];
globalThis.document={getElementById:id=>nodes.get(id),createElement:()=>new Element()};
globalThis.addEventListener=()=>{};
globalThis.fetch=async(url)=>{requests.push(url);return new Response(JSON.stringify({ip:'203.0.113.7',country:'US',capability:{strict:true,requestLimiter:false,transferLimiter:false}}))};
await import('../cloudflare-rh/public/network-lab.js');
assert.equal(requests.length,0);
await nodes.get('run').handlers.click();
assert.deepEqual(requests,['/api/network-lab/info']);
assert.ok(nodes.get('status').textContent.startsWith('检测结束'));
assert.equal(nodes.get('run').disabled,false);
assert.equal(nodes.get('stop').disabled,true);
assert.equal(nodes.get('export').disabled,false);
assert.ok(nodes.get('summary').children.some(x=>x.textContent.includes('严格模式')));
assert.ok(nodes.get('speed').children.some(x=>x.textContent==='未检测'));
assert.ok(nodes.get('ip').children.some(x=>x.textContent==='203.0.113.7'));
nodes.get('useCurrent').handlers.click();
assert.ok(nodes.get('baselineInfo').textContent.startsWith('基准：'));
console.log('网络诊断页面：入口、默认不外联、缺少限流不测速、报告与基准操作通过（模拟 DOM）');
