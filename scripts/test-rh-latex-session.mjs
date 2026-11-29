import assert from 'node:assert/strict';
import {compileInSession,protocol} from '../cloudflare-rh/src/latex-session-client.js';
function fixture(){
 const listeners=new Set(),sent=[],stages=[];let removed=0,frame;
 const host={location:{origin:'https://rhmath.example'},addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
 const source={postMessage:(data,origin)=>sent.push({data,origin})};
 frame={contentWindow:source,setAttribute(){},remove(){removed++}};
 const emit=(type,data={},origin=host.location.origin,from=source)=>{for(const fn of [...listeners])fn({source:from,origin,data:{protocol,type,...data}})};
 const ctrl=new AbortController(),payload={source:'中文数学',engine:'xelatex',mainFile:'main.tex',additionalFiles:{'a.png':Uint8Array.of(0,255)},arphic:false};
 const run=()=>compileInSession(payload,{signal:ctrl.signal,onProgress:s=>stages.push(s),host,createFrame:()=>frame,mount(){},startupMs:100});
 return {ctrl,payload,frame,run,emit,sent,stages,listeners,removed:()=>removed};
}
const a=fixture(),p=a.run();
a.emit('ready',{},'https://wrong.example');a.emit('ready',{},'https://rhmath.example',{});assert.equal(a.sent.length,0);
a.emit('ready');a.emit('ready');assert.equal(a.sent.length,1);assert.equal(a.sent[0].data.payload,a.payload);
assert.ok(!a.frame.srcdoc.includes('中文数学'));a.emit('progress',{stage:'compiling'});assert.deepEqual(a.stages,['compiling']);
const bytes=Uint8Array.of(37,80,68,70);a.emit('result',{result:{success:true,pdf:bytes}});assert.equal((await p).pdf,bytes);assert.equal(a.removed(),1);assert.equal(a.listeners.size,0);
const b=fixture(),q=b.run();b.emit('ready');b.ctrl.abort();await assert.rejects(q,/abort/i);assert.equal(b.removed(),1);assert.equal(b.listeners.size,0);b.emit('result',{result:{success:true,pdf:bytes}});
const c=fixture(),r=c.run();c.emit('ready');c.emit('result',{result:{success:true,pdf:'fake'}});await assert.rejects(r,/无效结果/);
const d=fixture(),s=d.run();d.emit('ready');d.emit('error',{message:'network'});await assert.rejects(s,/network/);assert.equal(d.removed(),1);
const e=fixture();await assert.rejects(e.run(),/启动超时/);assert.equal(e.removed(),1);
const f=fixture();f.ctrl.abort();assert.throws(()=>f.run(),/abort/i);
console.log('Session protocol: origin/source checks, cancellation, cleanup, invalid results and startup timeout passed (mock frame, not real browser).');
