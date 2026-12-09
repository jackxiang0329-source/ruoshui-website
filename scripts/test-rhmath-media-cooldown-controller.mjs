import assert from 'node:assert/strict';
// 执行真实页面控制器；DOM 与 HTTP 使用最小适配器，非浏览器验收。
class Element {
 constructor(){this.children=[];this.handlers={};this.dataset={};this.textContent='';this.value='';this.checked=false;this.disabled=false}
 addEventListener(name,fn){this.handlers[name]=fn}
 fire(name){return this.handlers[name]?.({preventDefault(){}})}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(){this.children=[]}
 querySelectorAll(){return this.children.flatMap(c=>c.children.filter(b=>Object.hasOwn(b.dataset,'mediaRefresh')))}
}
const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
globalThis.document={getElementById:get,createElement:()=>new Element()};globalThis.addEventListener=()=>{};
get('mediaForm').reset=()=>{get('access').value='';get('consent').checked=false;get('url').value=''};
let clock=1000,timer=null,calls=0,probeCalls=0,mode='normal';
Date.now=()=>clock;globalThis.setTimeout=fn=>{timer=fn;return 1};globalThis.clearTimeout=()=>{timer=null};
globalThis.fetch=async url=>{
 if(url==='/api/media/config')return Response.json({enabled:true});
 if(url==='/api/media/probe'){probeCalls++;return Response.json({version:'test',services:[]})}
 assert.equal(url,'/api/media/resolve');calls++;
 if(mode==='limited')return Response.json({retryAfter:5,error:'rate limit'},{status:429});
 if(mode==='malformed')return Response.json(null,{status:429});
 return Response.json({status:'redirect',url:'https://cdn.example.org/file.mp4'});
};
const idle=async()=>{for(let i=0;i<20;i++)await new Promise(setImmediate)};
const authorize=()=>{get('access').value='test';get('consent').checked=true};
await import('../cloudflare-rh/public/toolbox/media.js');await idle();assert.equal(get('resolve').disabled,false);
authorize();get('url').value='https://youtube.com/watch?v=1';get('mediaForm').fire('submit');await idle();assert.equal(calls,1);assert.equal(get('resolve').disabled,false);
const refresh=get('results').querySelectorAll()[0];assert.ok(refresh);
mode='limited';refresh.fire('click');await idle();assert.equal(calls,2);assert.match(get('cooldownStatus').textContent,/5 秒/);
for(const id of ['resolve','retry','probe'])assert.equal(get(id).disabled,true);
get('retry').fire('click');get('mediaForm').fire('submit');await get('probe').fire('click');assert.equal(calls,2);assert.equal(probeCalls,0);
get('clear').fire('click');authorize();get('url').value='https://youtube.com/watch?v=2';get('mediaForm').fire('submit');assert.equal(calls,2);assert.equal(get('resolve').disabled,true);
clock+=5000;timer();assert.equal(get('resolve').disabled,false);assert.equal(calls,2);
mode='malformed';get('mediaForm').fire('submit');await idle();assert.equal(calls,3);assert.match(get('cooldownStatus').textContent,/30 秒/);assert.match(get('status').textContent,/暂停/);
clock+=30000;timer();assert.equal(get('retry').disabled,false);assert.equal(calls,3);
mode='normal';get('retry').fire('click');await idle();assert.equal(calls,4);assert.match(get('status').textContent,/1\/1/);
console.log('真实控制器 + 模拟 DOM/HTTP：限流禁用、清空不解除、畸形响应回退、手动恢复与无自动请求通过');
