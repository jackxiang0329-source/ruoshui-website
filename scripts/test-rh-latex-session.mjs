import assert from 'node:assert/strict';
import {assessCompileResult} from '../cloudflare-rh/src/latex-starters.js';
import {compileInSession,protocol} from '../cloudflare-rh/src/latex-session-client.js';
import {UNIFIED_PROTOCOL,UNIFIED_RUNTIME,UNIFIED_BRIDGE,unifiedSnapshot,unifiedOptions,unifiedResult} from '../cloudflare-rh/latex-workbench/quick/unified-compile.mjs';
function fixture(runtime='siglum'){
 const listeners=new Set(),sent=[],stages=[];let removed=0,frame;
 const host={location:{origin:'https://rhmath.example'},addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
 const source={postMessage:(data,origin)=>sent.push({data,origin})};
 frame={contentWindow:source,setAttribute(){},remove(){removed++}};
 const emit=(type,data={},origin=host.location.origin,from=source)=>{for(const fn of [...listeners])fn({source:from,origin,data:{protocol:runtime==='busytex'?UNIFIED_PROTOCOL:protocol,type,...data}})};
 const ctrl=new AbortController(),payload={source:'中文数学',engine:'xelatex',mainFile:'main.tex',additionalFiles:{'a.png':Uint8Array.of(0,255)},arphic:false};
 const run=()=>compileInSession(payload,{signal:ctrl.signal,onProgress:s=>stages.push(s),host,createFrame:()=>frame,mount(){},startupMs:100,runtime});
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

const u=fixture('busytex'),up=u.run();
assert.equal(u.frame.src,UNIFIED_BRIDGE);assert.equal(u.sent.length,0);
u.emit('ready',{runtime:UNIFIED_RUNTIME},'https://wrong.example');assert.equal(u.sent.length,0);
u.emit('ready',{runtime:UNIFIED_RUNTIME});assert.equal(u.sent.length,1);assert.equal(u.sent[0].data.protocol,UNIFIED_PROTOCOL);
u.emit('result',{result:{runtime:UNIFIED_RUNTIME,success:true,pdf:bytes}});assert.equal((await up).runtime,UNIFIED_RUNTIME);
const wrong=fixture('busytex'),wp=wrong.run();wrong.emit('ready',{runtime:'other'});await assert.rejects(wp,/版本不匹配/);assert.equal(wrong.sent.length,0);assert.equal(wrong.removed(),1);
const missing=fixture('busytex'),mp=missing.run();missing.emit('error',{message:'统一中文资源包未安装'});await assert.rejects(mp,/未安装/);assert.equal(missing.sent.length,0);
const wrongResult=fixture('busytex'),wr=wrongResult.run();wrongResult.emit('ready',{runtime:UNIFIED_RUNTIME});wrongResult.emit('result',{result:{runtime:'siglum',success:true,pdf:bytes}});await assert.rejects(wr,/无效结果/);
const payload={source:String.raw`\documentclass{ctexart}\begin{document}\input{chapters/child}\end{document}`,engine:'xelatex',mainFile:'main.tex',additionalFiles:{'chapters/child.tex':new TextEncoder().encode('中文附件')},arphic:false};
const snapshot=unifiedSnapshot(payload),options=unifiedOptions(snapshot,'https://rhmath.example');
assert.equal(snapshot.settings.engine,'xe');assert.equal(snapshot.settings.collection,'extra');assert.equal(options.input,payload.source);assert.equal(options.mainTexPath,'main.tex');assert.deepEqual(options.additionalFiles,[{path:'chapters/child.tex',content:payload.additionalFiles['chapters/child.tex']}]);assert.equal(options.shellEscape,false);assert.equal(options.remoteEndpoint,undefined);
assert.throws(()=>unifiedSnapshot({...payload,engine:'external'}),/无效/);
assert.throws(()=>unifiedSnapshot({...payload,arphic:true}),/Arphic/);
for(const path of ['../escape.tex','main.tex','/absolute.tex'])assert.throws(()=>unifiedSnapshot({...payload,additionalFiles:{[path]:bytes}}));
assert.equal((await unifiedResult({success:true,exitCode:0,pdf:bytes})).success,false);
console.log('统一BusyTeX：同源握手、版本锁定、错误关闭、附件路径、原始引擎及真实PDF结果约束通过（模拟测试）。');

// Recheck the actual pass transcript on both sides of the bridge. Do not
// trust a claimed clean verdict or settle warnings from an incomplete log.
{
 const clean='Output written on main.pdf (1 page).';
 const pass=(cmd,channels={})=>({cmd,exit_code:0,texmflog:'',missfontlog:'',log:'',stdout:'',stderr:'',...channels});
 const raw=logs=>({success:true,exitCode:0,logs,pdf:new TextEncoder().encode('%PDF-1.4\n'+'x'.repeat(1200)+'\n%%EOF\n'),log:logs.map(p=>[`$ ${p.cmd}`,`EXITCODE: ${p.exit_code}`,'','TEXMFLOG:',p.texmflog,'==','MISSFONTLOG:',p.missfontlog,'==','LOG:',p.log,'==','STDOUT:',p.stdout,'==','STDERR:',p.stderr,'======'].join('\n')).join('\n\n')});
 const early=pass('xelatex main.tex',{stdout:'LaTeX Warning: There were undefined references.\nNo file main.bbl.'}),final=pass('xelatex main.tex',{log:clean});
 // Synthetic byte fixture tests the bridge contract only, not PDF rendering.
 const valid=raw([early,final]);
 for(const bad of [{...valid,pdf:valid.pdf.slice(0,200)},{...valid,pdf:new TextEncoder().encode('%PDF-1.4\n'+'x'.repeat(200)+'\n%%EOF\n')},{...valid,exitCode:1},{...valid,success:false}])assert.equal((await unifiedResult(bad)).success,false);
 const result=await unifiedResult(valid);
 assert.equal(result.success,true);assert.equal(result.error,'');assert.equal(result.qualityPasses.length,2);
 assert.equal(assessCompileResult(result,{unified:true}).reusable,true);
 assert.equal(assessCompileResult(result).reusable,false);
 for(const bad of [{...result,qualityPasses:null},{...result,log:result.log+'\nextra'},{...result,qualityPasses:result.qualityPasses.slice(1)},{...result,engineTrace:'not enough memo\nry for buffer allocation'},{...result,error:'real error'}])assert.equal(assessCompileResult(bad,{unified:true}).reusable,false);
 for(const fault of ['Missing character: x','internal error; cannot read font names','There were undefined references.']){
  const failed=await unifiedResult(raw([early,{...final,stderr:fault}]));
  assert.equal(assessCompileResult(failed,{unified:true}).reusable,false);
 }
 const layout=await unifiedResult(raw([early,{...final,log:clean+'\nOverfull \\hbox (2pt too wide)'}]));
 assert.equal(layout.error,'');assert.equal(assessCompileResult(layout,{unified:true}).reusable,true);assert.ok(assessCompileResult(layout,{unified:true}).warnings.includes('版面溢出'));
}
