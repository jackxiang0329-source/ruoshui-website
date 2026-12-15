import assert from 'node:assert/strict';
import {compileInSession,protocol} from '../cloudflare-rh/src/latex-session-client.js';
import {UNIFIED_PROTOCOL,UNIFIED_RUNTIME,UNIFIED_BRIDGE,unifiedSnapshot,unifiedOptions,unifiedResult} from '../cloudflare-rh/latex-workbench/quick/unified-compile.mjs';
import {CAPACITY_PREVIEW_RELEASE,CAPACITY_PREVIEW_QUERY,sessionRuntime,validateSessionBridgeReport,bridgeReport,capacityPreviewReport,ASSETS,CAPACITY_PRODUCTION_RELEASE,CAPACITY_PRODUCTION_QUERY,CAPACITY_PRODUCTION_PREFIX,capacityProductionReport,runtimeResourcePrefix,runtimeSessionQuery} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
function fixture(runtime='siglum',location={origin:'https://rhmath.example'}){
 const listeners=new Set(),sent=[],stages=[];let removed=0,frame;
 const host={location,addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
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

// Exercise the shared trace selection -> isolated session result -> main quality
// gate contract. Synthetic engine result and mock frame, not an actual SDK fault.
import {retainRuntimeTrace} from '../cloudflare-rh/src/latex-diagnose.js';
import {assessCompileLog} from '../cloudflare-rh/src/latex-starters.js';
const isolatedHardFaults=[
 ['Cannot enlarge memory, requested 603983872 bytes, but the limit is 603979776 bytes!','引擎内存或容量故障'],
 ['not enough memo\nry for buffer allocation','引擎内存或容量故障'],
 ['internal error; cannot read font names','底层字体初始化失败']
];
for(const [trace,warning] of isolatedHardFaults){
 const session=fixture(),pending=session.run();
 session.emit('ready');
 const result=retainRuntimeTrace({success:true,pdf:bytes,log:'Output written on main.pdf',error:''},trace);
 session.emit('result',{result});
 const received=await pending;
 assert.equal(received.engineTrace,trace);
 assert.equal(received.pdf,bytes);
 const quality=assessCompileLog(received.log,received.error,received.engineTrace);
 assert.equal(quality.reusable,false);
 assert.ok(quality.warnings.includes(warning));
 assert.equal(session.removed(),1);
 assert.equal(session.listeners.size,0);
}
const normalSession=fixture(),normalPending=normalSession.run();
normalSession.emit('ready');
normalSession.emit('result',{result:retainRuntimeTrace({success:true,pdf:bytes,log:'Output written on main.pdf',error:''},'normal progress')});
const normalReceived=await normalPending;
assert.equal(normalReceived.engineTrace,undefined);
assert.equal(assessCompileLog(normalReceived.log,normalReceived.error,normalReceived.engineTrace).reusable,true);
const failedSession=fixture(),failedPending=failedSession.run();
failedSession.emit('ready');
failedSession.emit('result',{result:retainRuntimeTrace({success:false,error:'exit 1',log:''},isolatedHardFaults[0][0])});
const failedReceived=await failedPending;
assert.equal(failedReceived.success,false);
assert.equal(failedReceived.engineTrace,isolatedHardFaults[0][0]);
assert.equal(failedReceived.pdf,undefined);
console.log('Isolated legacy session preserves hard runtime callbacks through shared PDF quality gate.');

// Explicit preview choice is bound to the same origin and expected version before source transfer.
const previewLocation={origin:'https://abc123.rhmath.pages.dev',search:CAPACITY_PREVIEW_QUERY};
assert.equal(sessionRuntime(previewLocation),CAPACITY_PREVIEW_RELEASE);
for(const loc of [{...previewLocation,origin:'https://rhmath.pages.dev'},{...previewLocation,origin:'https://abc123.rhmath.pages.dev.evil.example'},{...previewLocation,search:''},{...previewLocation,search:CAPACITY_PREVIEW_QUERY+'&x=1'}])assert.equal(sessionRuntime(loc),UNIFIED_RUNTIME);
const pv=fixture('busytex',previewLocation),pp=pv.run();
assert.equal(pv.frame.src,UNIFIED_BRIDGE+CAPACITY_PREVIEW_QUERY);
pv.emit('ready',{runtime:CAPACITY_PREVIEW_RELEASE});assert.equal(pv.sent.length,1);
pv.emit('result',{result:{runtime:CAPACITY_PREVIEW_RELEASE,success:true,pdf:bytes}});assert.equal((await pp).runtime,CAPACITY_PREVIEW_RELEASE);
const stale=fixture('busytex',previewLocation),sp=stale.run();stale.emit('ready',{runtime:UNIFIED_RUNTIME});await assert.rejects(sp,/版本不匹配/);assert.equal(stale.sent.length,0);
const mixed=fixture('busytex',previewLocation),xp=mixed.run();mixed.emit('ready',{runtime:CAPACITY_PREVIEW_RELEASE});mixed.emit('result',{result:{runtime:UNIFIED_RUNTIME,success:true,pdf:bytes}});await assert.rejects(xp,/无效结果/);
const prod=fixture('busytex',{origin:'https://rhmath.pages.dev',search:CAPACITY_PREVIEW_QUERY}),pr=prod.run();assert.equal(prod.frame.src,UNIFIED_BRIDGE);prod.emit('ready',{runtime:CAPACITY_PREVIEW_RELEASE});await assert.rejects(pr,/版本不匹配/);assert.equal(prod.sent.length,0);
assert.equal((await unifiedResult({success:false},CAPACITY_PREVIEW_RELEASE)).runtime,CAPACITY_PREVIEW_RELEASE);
await assert.rejects(unifiedResult({},'other'),/无效/);
console.log('PASS: preview session version, origin, stale handshake and mixed result refusal (mock frame).');

// Actual bridge validation helper: unsigned local build reports never authorize
// a public same-origin session. No resource requests or source transfer in these unit cases.
const fixed=bridgeReport();
const localBuild={schema:fixed.schema,kind:fixed.kind,resourceRoot:fixed.resourceRoot,assets:fixed.assets,
 status:'candidate-not-compiled',nativeImage:'fixture',baseLoader:ASSETS['texlive-extra.js'],
 packageDatabaseSha256:'0'.repeat(64),packages:[],files:[],required:[]};
for(const origin of ['http://127.0.0.1:4173','http://localhost:4173','https://[::1]:4173']){
 assert.equal(validateSessionBridgeReport(localBuild,{origin,search:''}),UNIFIED_RUNTIME);
}
for(const origin of ['https://rhmath.pages.dev','https://abc123.rhmath.pages.dev','https://127.0.0.1.example','https://localhost.evil.example','https://example.com','null','http://127.0.0.1:4173/path']){
 assert.throws(()=>validateSessionBridgeReport(localBuild,{origin,search:''}),/固定内核版本清单/);
}
assert.equal(validateSessionBridgeReport(fixed,{origin:'https://rhmath.pages.dev',search:CAPACITY_PREVIEW_QUERY}),UNIFIED_RUNTIME);
assert.equal(validateSessionBridgeReport(capacityPreviewReport(),previewLocation),CAPACITY_PREVIEW_RELEASE);
assert.throws(()=>validateSessionBridgeReport(localBuild,previewLocation),/固定内核版本清单/);
assert.throws(()=>validateSessionBridgeReport(fixed,previewLocation),/版本不匹配/);
assert.throws(()=>validateSessionBridgeReport(capacityPreviewReport(),{origin:previewLocation.origin,search:''}),/版本不匹配/);
console.log('PASS: loopback-only candidate build reports; production/preview fixed version required (unit contract).');

import {runnerOptions} from '../cloudflare-rh/latex-workbench/quick/busytex-contract.mjs';
const productionLocation={origin:'https://rhmath.pages.dev',search:CAPACITY_PRODUCTION_QUERY};
assert.equal(sessionRuntime(productionLocation),CAPACITY_PRODUCTION_RELEASE);
assert.equal(runtimeSessionQuery(CAPACITY_PRODUCTION_RELEASE),CAPACITY_PRODUCTION_QUERY);
assert.equal(runtimeResourcePrefix(CAPACITY_PRODUCTION_RELEASE),CAPACITY_PRODUCTION_PREFIX);
for(const loc of [
 {...productionLocation,origin:previewLocation.origin},
 {...productionLocation,origin:'https://rhmath.pages.dev.evil.example'},
 {...productionLocation,origin:'http://rhmath.pages.dev'},
 {...productionLocation,search:''},
 {...productionLocation,search:CAPACITY_PRODUCTION_QUERY+'&x=1'},
 {...productionLocation,search:CAPACITY_PRODUCTION_QUERY+CAPACITY_PRODUCTION_QUERY}
])assert.equal(sessionRuntime(loc),UNIFIED_RUNTIME);
assert.equal(validateSessionBridgeReport(capacityProductionReport(),productionLocation),CAPACITY_PRODUCTION_RELEASE);
for(const report of [fixed,capacityPreviewReport(),localBuild])assert.throws(()=>validateSessionBridgeReport(report,productionLocation));
assert.throws(()=>validateSessionBridgeReport(capacityProductionReport(),previewLocation));
const releaseSession=fixture('busytex',productionLocation),rp=releaseSession.run();
assert.equal(releaseSession.frame.src,UNIFIED_BRIDGE+CAPACITY_PRODUCTION_QUERY);
releaseSession.emit('ready',{runtime:CAPACITY_PRODUCTION_RELEASE});
assert.equal(releaseSession.sent.length,1);
releaseSession.emit('result',{result:{runtime:CAPACITY_PRODUCTION_RELEASE,success:true,pdf:bytes}});
assert.equal((await rp).runtime,CAPACITY_PRODUCTION_RELEASE);
for(const other of [UNIFIED_RUNTIME,CAPACITY_PREVIEW_RELEASE]){
 const oldSession=fixture('busytex',productionLocation),p=oldSession.run();
 oldSession.emit('ready',{runtime:other});await assert.rejects(p,/版本不匹配/);assert.equal(oldSession.sent.length,0);
 const wrongPdf=fixture('busytex',productionLocation),q=wrongPdf.run();wrongPdf.emit('ready',{runtime:CAPACITY_PRODUCTION_RELEASE});
 wrongPdf.emit('result',{result:{runtime:other,success:true,pdf:bytes}});await assert.rejects(q,/无效结果/);
}
const load=runnerOptions('extra',()=>{},true,CAPACITY_PRODUCTION_RELEASE);
assert.equal(load.busytexBasePath,CAPACITY_PRODUCTION_PREFIX.slice(0,-1));
assert.deepEqual(load.preloadDataPackages,['texlive-extra.js','texlive-rhmath-zh.js'].map(n=>CAPACITY_PRODUCTION_PREFIX+n));
assert.equal(runnerOptions('extra',()=>{},true).busytexBasePath,'/texlyre/core/busytex');
assert.equal(runnerOptions('extra',()=>{},true,CAPACITY_PREVIEW_RELEASE).busytexBasePath,'/texlyre/core/busytex');
assert.throws(()=>runnerOptions('extra',()=>{},true,'https://elsewhere.example'),/未知编译内核/);
assert.equal((await unifiedResult({success:false},CAPACITY_PRODUCTION_RELEASE)).runtime,CAPACITY_PRODUCTION_RELEASE);
console.log('PASS: explicit production candidate session, fixed versioned runner paths, mixed-version refusal and ordinary default unchanged (mock frame)');
