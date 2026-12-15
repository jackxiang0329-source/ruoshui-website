import assert from 'node:assert/strict';
import {createEngineGate,singleOperationCompiler,engineStage,engineMountOptions,createEngineTrace} from '../cloudflare-rh/src/latex-engine-gate.js';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise}};
const events=[],gate=createEngineGate(b=>events.push(b)),live=new AbortController();
let unloads=0,creates=0,operations=0;
const factory=()=>{creates++;return {init:async()=>{},unload(){unloads++}}};
// Cancel during init, before operation starts.
const first=new AbortController(),init=deferred();
const a=gate.run(()=>({init:()=>init.promise,unload(){unloads++}}),first.signal,()=>operations++);
assert.equal(gate.busy,true);
first.abort();
await assert.rejects(gate.run(factory,live.signal,()=>0),/上一引擎/);
assert.equal(creates,0);
assert.equal(unloads,0);
init.resolve();await assert.rejects(a,/abort/i);
assert.equal(operations,0);
assert.equal(unloads,1);
assert.equal(gate.busy,false);
// Cancel during package download or actual compile; ignore late result, retain ownership.
const second=new AbortController(),entered=deferred(),compile=deferred();
const b=gate.run(factory,second.signal,async()=>{entered.resolve();return compile.promise});
await entered.promise;second.abort();
assert.equal(gate.busy,true);
await assert.rejects(gate.run(factory,live.signal,()=>0),/上一引擎/);
assert.equal(unloads,1);
compile.resolve('old PDF');await assert.rejects(b,/abort/i);
assert.equal(unloads,2);
assert.equal(gate.busy,false);
// Cleanup must finish before ownership can pass.
const clean=deferred(),cleanEntered=deferred();
const c=gate.run(()=>({init:async()=>{},unload(){cleanEntered.resolve();return clean.promise}}),live.signal,()=>42);
await cleanEntered.promise;assert.equal(gate.busy,true);
await assert.rejects(gate.run(factory,live.signal,()=>0),/上一引擎/);
clean.resolve();assert.equal(await c,42);
assert.equal(gate.busy,false);
assert.equal(await gate.run(factory,live.signal,()=>7),7);
await assert.rejects(gate.run(factory,live.signal,()=>{throw Error('network')}),/network/);
assert.equal(gate.busy,false);
await assert.rejects(gate.run(()=>{throw Error('constructor')},live.signal,()=>0),/constructor/);
assert.equal(gate.busy,false);
await assert.rejects(gate.run(factory,first.signal,()=>0),/abort/i);
assert.equal(gate.busy,false);
assert.equal(events.filter(x=>x).length,events.filter(x=>!x).length);
class Mock{async generateFormat(){throw Error('must never start background generation')}}
assert.equal(await new (singleOperationCompiler(Mock))().generateFormat(),null);
assert.match(engineStage('compiling'),/编译/);
assert.equal(engineStage('constructor'),'引擎正在处理资源…');
assert.equal(engineStage('__proto__'),'引擎正在处理资源…');
console.log('Engine operation gate: delayed initialization/compile, cancellation, async cleanup, retry and background format guard passed.');

assert.deepEqual(engineMountOptions('pdflatex'),{enableLazyFS:true});
assert.deepEqual(engineMountOptions('xelatex'),{enableLazyFS:true});
assert.throws(()=>engineMountOptions('lualatex'));
const trace=createEngineTrace();
assert.equal(trace.read(),'');
trace.push('[TeX ERR] Fontconfig error: Cannot load default config file');
for(let i=0;i<100;i++)trace.push('normal '+i);
assert.ok(trace.read().includes('Fontconfig error'));
assert.ok(trace.read().includes('normal 99'));
assert.ok(!trace.read().includes('normal 0\n'));
assert.ok(trace.read().includes('已省略'));
for(let i=0;i<100;i++)trace.push('[TeX ERR] '+i+' '+'X'.repeat(10000));
assert.ok(trace.read().length<=56000);
assert.ok(trace.read().includes('[独立错误回调节选]'));
assert.ok(!trace.read().includes('X'.repeat(1000)));
assert.equal(createEngineTrace().read(),'');

const capacityTrace=createEngineTrace();
capacityTrace.push('not enough memo\nry for buffer allocation');
for(let i=0;i<100;i++)capacityTrace.push('ordinary progress '+i);
assert.match(capacityTrace.read(),/not enough memo\nry for buffer allocation/);
assert.match(capacityTrace.read(),/独立错误回调节选/);

// A failed unload cannot release a module-global worker for another attempt.
for(const stage of ['success','operation-error','init-error','cancelled']){
 const notifications=[],broken=createEngineGate(b=>notifications.push(b)),abort=new AbortController();
 const cleanup=Error('fixture unload failure');let made=0,ran=0;
 const factory=()=>{made++;return {init:async()=>{if(stage==='init-error')throw Error('fixture init')},unload:async()=>{throw cleanup}}};
 await assert.rejects(broken.run(factory,abort.signal,async()=>{
  ran++;
  if(stage==='operation-error')throw Error('fixture operation');
  if(stage==='cancelled')abort.abort();
  return 'unqualified PDF';
 }),e=>e.cause===cleanup&&/清理失败/.test(e.message));
 assert.equal(broken.blocked,true);assert.equal(broken.busy,true);
 assert.match(broken.waitMessage,/保存或导出工程后刷新/);
 await assert.rejects(broken.run(factory,new AbortController().signal,()=>0),/清理失败/);
 assert.equal(made,1);assert.equal(ran,stage==='init-error'?0:1);
 assert.deepEqual(notifications,[true,true]);
}
// A new page owns a fresh gate, rather than silently resetting the poisoned one.
const fresh=createEngineGate();
assert.equal(fresh.blocked,false);assert.equal(await fresh.run(factory,live.signal,()=>9),9);
console.log('Unconfirmed cleanup blocks further shared worker operations, discards unqualified result, and requires a fresh page.');
