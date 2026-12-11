import assert from 'node:assert/strict';
import {prepareGameVideo} from '../cloudflare-rh/src/gameanything-ai-video.js';
// Deterministic media-event simulation. Real codec/browser acceptance is separate.
class Events{
 constructor(){this.listeners=new Map()}
 addEventListener(k,f,o){const a=this.listeners.get(k)||[];a.push({f,once:o?.once});this.listeners.set(k,a)}
 removeEventListener(k,f){this.listeners.set(k,(this.listeners.get(k)||[]).filter(x=>x.f!==f))}
 emit(k){for(const x of [...(this.listeners.get(k)||[])]){if(x.once)this.removeEventListener(k,x.f);x.f()}}
 get total(){return [...this.listeners.values()].reduce((n,a)=>n+a.length,0)}
}
async function fixture(mode,action){
 const signal=new Events();signal.aborted=false;
 signal.throwIfAborted=()=>{if(signal.aborted)throw Error('aborted')};
 signal.abort=()=>{signal.aborted=true;signal.reason=Error('aborted');signal.emit('abort')};
 let draws=0,revoke=0,paused=0,removed=0,loads=0,seek=0,timerId=0;
 const timers=new Map(),v=new Events();
 Object.assign(v,{duration:10,videoWidth:1920,videoHeight:1080,readyState:2,pause(){paused++},removeAttribute(){removed++},load(){loads++}});
 let t=0;
 Object.defineProperty(v,'src',{set(){if(mode==='metadataError')v.emit('error');else if(mode==='abort')signal.abort();else v.emit('loadedmetadata')}});
 Object.defineProperty(v,'currentTime',{get(){return t},set(x){t=x;seek++;if(mode==='seekError'&&seek===2)v.emit('error');else if(mode==='timeout'&&seek===1){for(const f of [...timers.values()])f()}else v.emit('seeked')}});
 const canvas={width:0,height:0,getContext(){return {fillRect(){},drawImage(){draws++}}},toDataURL(){return 'data:image/jpeg;base64,AAAA'}};
 const globals={document:{createElement:k=>k==='video'?v:canvas},URL:{createObjectURL:()=>'blob:mock',revokeObjectURL:()=>revoke++},setTimeout:f=>{timers.set(++timerId,f);return timerId},clearTimeout:id=>timers.delete(id)};
 const saved=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 try{
  for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
  const file={size:100,type:'video/mp4',slice(){return {arrayBuffer:async()=>new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]).buffer}}};
  await action({file,signal,canvas,stats:()=>({draws,revoke,paused,removed,loads,seek,timers:timers.size,listeners:v.total+signal.total})});
 }finally{for(const [k,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k]}}
}
for(const mode of ['ok','metadataError','seekError','abort','timeout'])await fixture(mode,async({file,signal,canvas,stats})=>{
 if(mode==='ok'){
  const frames=await prepareGameVideo(file,signal);
  assert.deepEqual(frames.map(x=>x.time),[1.5,5,8.5]);assert.ok(frames.every(x=>x.url.startsWith('data:image/jpeg')));
  assert.equal(stats().draws,3);assert.deepEqual([canvas.width,canvas.height],[0,0]);
 }else await assert.rejects(prepareGameVideo(file,signal));
 const s=stats();assert.deepEqual([s.revoke,s.paused,s.removed,s.loads],[1,1,1,1]);assert.deepEqual([s.listeners,s.timers],[0,0]);
});
await fixture('ok',async({file,signal,stats})=>{await assert.rejects(prepareGameVideo({...file,type:'video/avi'},signal));assert.equal(stats().revoke,0)});
console.log('GameAnything 视频事件模拟、取消、超时与资源清理通过');
