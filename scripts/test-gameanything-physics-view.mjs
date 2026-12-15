import assert from 'node:assert/strict';
import {sampleVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {mountPhysics,standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++};
function fixture(){
 let next=1,frames=new Map();
 class E{constructor(tag){this.tag=tag;this.ownerDocument=doc;this.children=[];this.style={};this.events={};this.textContent=''}append(x){this.children.push(x)}replaceChildren(){this.children=[]}setAttribute(){}focus(){}contains(x){return x===this||this.children.includes(x)}getContext(){return null}setPointerCapture(){}addEventListener(k,f){(this.events[k]??=new Set()).add(f)}removeEventListener(k,f){this.events[k]?.delete(f)}emit(k,e={}){for(const f of [...(this.events[k]||[])])f(e)}}
 const win={events:{},addEventListener:E.prototype.addEventListener,removeEventListener:E.prototype.removeEventListener,emit:E.prototype.emit,requestAnimationFrame(f){const id=next++;frames.set(id,f);return id},cancelAnimationFrame(id){frames.delete(id)}};
 const doc={defaultView:win,hidden:false,events:{},addEventListener:E.prototype.addEventListener,removeEventListener:E.prototype.removeEventListener,emit:E.prototype.emit,createElement:t=>new E(t),getElementById:()=>root};const root=new E('main');
 const all=()=>{const walk=e=>[e,...e.children.flatMap(walk)];return walk(root)};return {root,doc,win,frames,all,tick(t){const list=[...frames.values()];frames.clear();list.forEach(f=>f(t))}};
}
const a=fixture(),dispose=mountPhysics(a.root,sampleVoxel);const find=t=>a.all().find(e=>e.textContent===t);const status=()=>a.all().find(e=>e.tag==='p').textContent;
ok(status().includes('已暂停'));ok(a.frames.size===0);find('开始 / 继续').emit('click');ok(a.frames.size===1);find('开始 / 继续').emit('click');ok(a.frames.size===1);
const panel=a.all().find(e=>e.tag==='div');panel.emit('keydown',{code:'KeyD',preventDefault(){}});a.tick(0);a.tick(100);ok(status().includes('0.74'));find('暂停').emit('click');ok(a.frames.size===0);ok(status().includes('已暂停'));find('开始 / 继续').emit('click');a.tick(1000);a.tick(1100);ok(status().includes('0.74'));a.doc.hidden=true;a.doc.emit('visibilitychange');ok(a.frames.size===0);find('开始 / 继续').emit('click');ok(a.frames.size===0);a.doc.hidden=false;find('重开').emit('click');ok(status().includes('0.50'));ok(a.frames.size===1);dispose();dispose();ok(a.frames.size===0);ok(Object.values(a.win.events).every(s=>s.size===0));ok(Object.values(a.doc.events).every(s=>s.size===0));
const html=standalonePhysics({...sampleVoxel,title:'</script><script>alert(1)</script>'});ok(!html.includes('</script><script>alert(1)'));ok(html.includes("connect-src 'none'"));const b=fixture();new Function('document',html.match(/<script>([\s\S]*)<\/script>/)[1])(b.doc);ok(b.all().some(e=>e.textContent.includes('已暂停')));b.all().find(e=>e.textContent==='开始 / 继续').emit('click');b.tick(0);b.tick(100);ok(b.frames.size===1);b.win.emit('pagehide',{persisted:false});ok(b.frames.size===0);
console.log('GameAnything 连续试玩生命周期：'+n+'项模拟断言通过');
