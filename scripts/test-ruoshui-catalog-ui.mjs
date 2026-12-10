import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
class Element{constructor(){this.children=[];this.events={};this.attrs={};this.value='';this.textContent='';this.disabled=false}get childElementCount(){return this.children.length}append(...items){this.children.push(...items)}replaceChildren(){this.children=[]}setAttribute(k,v){this.attrs[k]=v}addEventListener(k,fn){this.events[k]=fn}}
const ids=['subject','limit','lookup','status','results','previous','next','page','browse','find'];const el=Object.fromEntries(ids.map(k=>[k,new Element()]));el.subject.value='math';el.limit.value='10';globalThis.document={getElementById:k=>el[k],createElement:()=>new Element()};
const calls=[],pending=[];globalThis.fetch=(url,options)=>{calls.push({url,options});return new Promise(resolve=>pending.push(resolve))};
const item=(id,subject='math',title=id)=>({id,subject,title,publishedAt:'2026-12-10T00:00:00Z'});
const settle=()=>new Promise(r=>setImmediate(r));const answer=async(data,status=200)=>{pending.shift()(new Response(JSON.stringify(data),{status}));await settle()};
await import('../cloudflare-rh/public/public-catalog.mjs');eq(calls.length,0);eq(el.next.disabled,true);eq(el.previous.disabled,true);
el.browse.events.click();eq(el.results.attrs['aria-busy'],'true');eq(calls[0].options.credentials,'omit');eq(calls[0].options.redirect,'error');const rows=Array.from({length:10},(_,i)=>item('a'+i));await answer({items:rows,nextAfter:'a9'});eq(el.results.children.length,10);eq(el.next.disabled,false);eq(el.page.textContent,'第 1 页');
el.next.events.click();eq(new URL(calls.at(-1).url,'https://fixture.test').searchParams.get('after'),'a9');await answer({items:[item('z')],nextAfter:null});eq(el.page.textContent,'第 2 页');eq(el.next.disabled,true);eq(el.previous.disabled,false);
el.previous.events.click();await answer({items:rows,nextAfter:'a9'});eq(el.page.textContent,'第 1 页');
el.subject.value='physics';el.subject.events.change();el.subject.value='chemistry';el.subject.events.change();eq(calls.at(-2).options.signal.aborted,true);await answer({items:[item('p','physics')],nextAfter:null});eq(el.results.children.length,0);eq(el.results.attrs['aria-busy'],'true');await answer({items:[],nextAfter:null});eq(el.status.textContent,'暂无已发布条目。');eq(el.next.disabled,true);
el.lookup.value='BAD';const count=calls.length;el.find.events.click();eq(calls.length,count);eq(el.status.textContent.startsWith('请输入'),true);
el.lookup.value='a';el.find.events.click();await answer({item:item('a','math','<img src=x onerror=alert(1)>')});eq(el.results.children[0].children[0].textContent,'<img src=x onerror=alert(1)>');eq(el.page.textContent,'');eq(el.next.disabled,true);
for(const [code,message] of [[404,'公开目录暂未启用。'],[429,'查询过于频繁，请稍后重试。'],[503,'目录暂时不可用，请稍后重试。']]){el.browse.events.click();await answer({error:'secret'},code);eq(el.status.textContent,message);eq(el.next.disabled,true)}
el.subject.value='math';el.browse.events.click();await answer({items:[item('a','physics')],nextAfter:null});eq(el.status.textContent,'目录返回的数据无效。');
el.browse.events.click();await answer({items:[item('a')],nextAfter:'a'});eq(el.status.textContent,'目录返回的数据无效。');
el.browse.events.click();await answer({items:[item('a')],nextAfter:null});eq(el.status.textContent,'本页 1 条公开目录。');eq(el.results.attrs['aria-busy'],'false');
// Align browser response validation with the server's calendar and Unicode contract.
for(const publishedAt of ['2026-02-30T00:00:00Z','2025-02-29T00:00:00Z','0000-01-01T00:00:00Z','2026-12-10T24:00:00Z','2026-12-10t00:00:00z']){
 el.browse.events.click();await answer({items:[{...item('a'),publishedAt}],nextAfter:null});eq(el.status.textContent,'目录返回的数据无效。');eq(el.results.children.length,0);
}
for(const title of [' ','a\0b','\ud800','中'.repeat(513),'😀'.repeat(513)]){
 el.browse.events.click();await answer({items:[item('a','math',title)],nextAfter:null});eq(el.status.textContent,'目录返回的数据无效。');eq(el.results.children.length,0);
}
for(const [title,publishedAt] of [['😀'.repeat(512),'2024-02-29T00:00:00Z'],['中'.repeat(512),'0001-01-01T00:00:00Z']]){
 el.browse.events.click();await answer({items:[{...item('a','math',title),publishedAt}],nextAfter:null});eq(el.status.textContent,'本页 1 条公开目录。');eq(el.results.children[0].children[0].textContent,title);
}
// A late response must not render after the request's own timeout, even if a fetch shim ignores abort.
const originalTimer=globalThis.setTimeout;let fire;
try{globalThis.setTimeout=(fn,ms,...args)=>{if(ms===8000){fire=fn;return 0}return originalTimer(fn,ms,...args)};
 el.browse.events.click();fire();eq(calls.at(-1).options.signal.aborted,true);await settle();eq(el.results.attrs['aria-busy'],'false');eq(el.status.textContent,'查询超时，请重试。');await answer({items:[item('a')],nextAfter:null});eq(el.status.textContent,'查询超时，请重试。');eq(el.results.children.length,0);eq(el.results.attrs['aria-busy'],'false');
 el.browse.events.click();let cancelled=false;pending.shift()(new Response(new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancelled=true}})));await settle();fire();await settle();eq(cancelled,true);eq(el.status.textContent,'查询超时，请重试。');eq(el.results.children.length,0);eq(el.results.attrs['aria-busy'],'false');
}finally{globalThis.setTimeout=originalTimer}
// Invalid JSON, UTF-8, oversized declared and streamed bodies must fail closed.
const badBody=async response=>{el.browse.events.click();pending.shift()(response);await settle();eq(el.status.textContent,'目录返回的数据无效。');eq(el.results.children.length,0);eq(el.results.attrs['aria-busy'],'false')};
await badBody(new Response('{'));
await badBody(new Response(new Uint8Array([0xff])));
await badBody(new Response(null));
let tooLargeCancelled=false;await badBody(new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(1))},cancel(){tooLargeCancelled=true}}),{headers:{'Content-Length':'262145'}}));eq(tooLargeCancelled,true);
let streamedCancelled=false;await badBody(new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(262145))},cancel(){streamedCancelled=true}})));eq(streamedCancelled,true);
await badBody(new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array());c.close()}})));
// A maximal permitted page with JSON escaping fits within the byte budget.
el.limit.value='50';el.browse.events.click();const large=Array.from({length:50},(_,i)=>item('a'+String(i).padStart(2,'0'),'math','x'+'\u0001'.repeat(511)));await answer({items:large,nextAfter:null});eq(el.results.children.length,50);eq(el.status.textContent,'本页 50 条公开目录。');
const html=await readFile(new URL('../cloudflare-rh/public/public-catalog.html',import.meta.url),'utf8');const css=await readFile(new URL('../cloudflare-rh/public/public-catalog.css',import.meta.url),'utf8');for(const id of ids)eq(html.includes('id="'+id+'"'),true);eq(css.includes('@media(max-width:480px)'),true);eq(html.includes('aria-live="polite"'),true);eq(html.includes('width=device-width'),true);
console.log('Catalog UI: '+n+' assertions passed (mock DOM and fetch; no browser)');
