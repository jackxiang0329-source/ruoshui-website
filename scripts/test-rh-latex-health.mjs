import assert from 'node:assert/strict';
import {validateRuntimeManifest,assetNames,smokeSource,runtimeProbe,runtimeCases,classifyProbe,runRuntimeCases,wasmHeader,probeWasm,missingMarkers,readBounded,PINNED_MANIFEST_SHA256} from '../cloudflare-rh/src/latex-health.js';
import {createHash,webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const release='test-release',payload=new TextEncoder().encode('/* test JS */'),sha256=createHash('sha256').update(payload).digest('hex');
const xzPayload=Uint8Array.of(0,97,115,109,1,0,0,0);
const m={schema:1,release,upstreamManifestSha256:'a'.repeat(64),assets:Object.fromEntries(assetNames.map(n=>[n,n.endsWith('.wasm')?{sha256:createHash('sha256').update(xzPayload).digest('hex'),bytes:xzPayload.length}:{sha256,bytes:payload.length}]))};
assert.equal(validateRuntimeManifest(m,release),m);
assert.throws(()=>validateRuntimeManifest(m,'wrong'));
assert.throws(()=>validateRuntimeManifest({...m,assets:{}},release));
assert.match(smokeSource,/\\begin\{document\}/);
const signal=new AbortController().signal;
const fake=async(url)=>url.endsWith('.json')?new Response(JSON.stringify(m)):new Response(url.endsWith('.wasm')?xzPayload:payload,{headers:{'content-type':url.endsWith('.wasm')?'application/wasm':'application/javascript'}});
assert.deepEqual(await runtimeProbe(release,signal,fake),assetNames);
const bad=async(url)=>url.endsWith('.json')?new Response(JSON.stringify(m)):new Response(new Uint8Array(payload.length),{headers:{'content-type':'application/javascript'}});
await assert.rejects(runtimeProbe(release,signal,bad),/完整性/);
const html=async(url)=>url.endsWith('.json')?new Response(JSON.stringify(m)):new Response('<html>',{headers:{'content-type':'text/html'}});
await assert.rejects(runtimeProbe(release,signal,html),/资源类型/);
console.log('Runtime manifest and resource integrity regression tests passed.');

const cases=runtimeCases(),valid=()=>true;
assert.equal(cases.length,4);
assert.equal(cases.filter(x=>x.arphic).length,1);
assert.ok(cases[3].files['sections/proof.tex'].includes('RHMathChildMarker'));
assert.equal(classifyProbe({success:false},valid).outcome,'failed');
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'},()=>false).outcome,'failed');
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'Missing character: x'},valid).outcome,'failed');
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'},valid).outcome,'passed');
const events=[],tested=await runRuntimeCases({signal,pdfValid:valid,onCase:(item,row)=>events.push([item.id,!!row]),run:async item=>{if(item.id==='xe-basic')throw Error('internal details');return {success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'}}});
assert.equal(tested.length,4);assert.equal(tested[1].outcome,'failed');assert.equal(tested[3].outcome,'passed');assert.equal(events.length,8);assert.ok(!JSON.stringify(tested).includes('internal details'));
const aborted=new AbortController();aborted.abort();let calls=0;
await assert.rejects(runRuntimeCases({signal:aborted.signal,pdfValid:valid,run:async()=>{calls++}}),/abort/i);assert.equal(calls,0);
console.log('Independent four-case runtime checks, failure isolation and cancellation passed.');

const wasm=Uint8Array.of(0,97,115,109,1,0,0,0);
assert.ok(wasmHeader(wasm));assert.ok(!wasmHeader(wasm.slice(0,7)));assert.ok(!wasmHeader(Uint8Array.of(0,97,115,109,2,0,0,0)));
const wasmFetch=async()=>new Response(wasm,{status:206,headers:{'content-type':'application/wasm','content-range':'bytes 0-7/100'}});
assert.deepEqual(await probeWasm('https://example.invalid',signal,wasmFetch),{status:206,rangeSupported:true});
await assert.rejects(probeWasm('https://example.invalid',signal,async()=>new Response('<html>',{headers:{'content-type':'text/html'}})),/资源类型/);
await assert.rejects(probeWasm('https://example.invalid',signal,async()=>new Response(wasm.slice(0,7),{headers:{'content-type':'application/wasm'}})),/文件头/);
await assert.rejects(probeWasm('https://example.invalid',signal,async()=>new Response(wasm,{status:206,headers:{'content-type':'application/wasm','content-range':'bytes 8-15/100'}})),/Range/);
assert.deepEqual(missingMarkers('xe-chinese','RHMathXeChinese 中 文 编 译 验 收 RHMathChildMarker 中文证明'),[]);
assert.deepEqual(missingMarkers('pdf-chinese','RHMathPdfChinese'),['中文编译验收']);
const checkedText=await runRuntimeCases({signal,pdfValid:valid,run:async()=>({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'}),extractText:async()=> 'RHMath runtime acceptance'});
assert.equal(checkedText[0].textVerified,true);assert.equal(checkedText[2].outcome,'failed');
console.log('WASM bounded header probe and PDF text-marker checks passed.');

assert.throws(()=>validateRuntimeManifest(m,release,PINNED_MANIFEST_SHA256),/摘要/);
assert.equal(validateRuntimeManifest({...m,upstreamManifestSha256:PINNED_MANIFEST_SHA256},release,PINNED_MANIFEST_SHA256).release,release);
assert.deepEqual(await readBounded(new Response(Uint8Array.of(1,2,3)),3,signal,true),Uint8Array.of(1,2,3));
await assert.rejects(readBounded(new Response(Uint8Array.of(1)),3,signal,true),/长度/);
let cancelled=false;
const stream=new ReadableStream({start(c){c.enqueue(Uint8Array.of(1,2));c.enqueue(Uint8Array.of(3,4))},cancel(){cancelled=true}});
await assert.rejects(readBounded(new Response(stream),3,signal,true),/大小/);
assert.equal(cancelled,true);
assert.equal(stream.locked,false);
await assert.rejects(readBounded(new Response(Uint8Array.of(1)),3,aborted.signal),/abort/i);
await assert.rejects(runtimeProbe(release,signal,async()=>new Response('x'.repeat(16385))),/大小/);
await assert.rejects(runtimeProbe(release,signal,fake,PINNED_MANIFEST_SHA256),/摘要/);
console.log('Runtime response bounds, reader cleanup and pinned release digest passed.');

const extended=runtimeCases('extended');
assert.deepEqual(extended.map(x=>x.id),['pdf-reference','pdf-bibtex','pdf-tikz','xe-reference','xe-bibtex','xe-book']);
assert.match(extended[0].source,/\\ref\{eq:probe\}/);
assert.match(extended[1].files['references.bib'],/RHMathBibliographyMarker/);
assert.match(extended[2].source,/\\begin\{tikzpicture\}/);
assert.throws(()=>runtimeCases('unknown'),/未知/);
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5)},valid).outcome,'failed');
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'! Undefined control sequence.'},valid).outcome,'failed');
assert.deepEqual(missingMarkers('pdf-reference','RHMathReference ??.'),['RHMathReference 7.']);
assert.deepEqual(missingMarkers('pdf-bibtex','RHMathCitation [1].'),['RHMathBibliographyMarker']);
assert.deepEqual(missingMarkers('pdf-bibtex','RHMathCitation [1]. RHMathBibliographyMarker'),[]);
const fixtureText=['RHMathReference 7.','RHMathCitation [1]. RHMathBibliographyMarker','RHMathTikZMarker','RHMathReference 7.','RHMathCitation [1]. RHMathBibliographyMarker','RHMathChineseBookMarker 中文数学证明 RHMathBookReference 1.1. 基本不等式 练习'];
let fixtureIndex=0;
const extendedPassed=await runRuntimeCases({suite:'extended',signal,pdfValid:valid,run:async()=>({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'}),extractText:async()=>fixtureText[fixtureIndex++]});
assert.ok(extendedPassed.every(x=>x.outcome==='passed'&&x.textVerified));
const extendedUnverified=await runRuntimeCases({suite:'extended',signal,pdfValid:valid,run:async()=>({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'})});
assert.ok(extendedUnverified.every(x=>x.outcome==='failed'));
console.log('Extended reference, bibliography and TikZ marker acceptance checks passed.');

assert.equal(extended.filter(x=>x.engine==='xelatex').length,3);
assert.match(extended[5].source,/\\documentclass\[UTF8,fontset=fandol,openany\]\{ctexbook\}/);
assert.match(extended[5].source,/\\tableofcontents/);
assert.match(extended[5].source,/RHMathBookReference \\ref\{eq:basic\}/);
assert.match(extended[5].files['chapters/chapter01.tex'],/RHMathChineseBookMarker/);
assert.deepEqual(missingMarkers('xe-book',fixtureText[5].replace('1.1.','??.')),['RHMathBookReference 1.1.']);
for(const warning of ['No file main.bbl.','Please run Biber','Label(s) may have changed','I couldn\'t open database file references.bib','[RHMath：中间日志已省略]','./chapter.tex:3: Undefined control sequence','The font "FandolSong-Regular"\n(fontspec) cannot be found.']){
 assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf\n'+warning},valid).outcome,'failed',warning);
}
assert.equal(classifyProbe({success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf\nOverfull \\hbox'},valid).outcome,'passed');

// A successful PDF cannot erase a recorded native font initialization failure.
import {assessCompileLog as assessNativeTrace} from '../cloudflare-rh/src/latex-starters.js';
const nativeTrace='[TeX ERR] internal error; cannot read font names';
const successfulProbe={success:true,pdf:new Uint8Array(5),log:'Output written on main.pdf'};
for(const field of ['log','error','engineTrace']){
 const result={...successfulProbe,[field]:field==='log'?successfulProbe.log+'\n'+nativeTrace:nativeTrace};
 const quality=assessNativeTrace(result.log,result.error,result.engineTrace);
 assert.equal(quality.reusable,false,field);assert.ok(quality.warnings.includes('底层字体初始化失败'));
 assert.equal(classifyProbe(result,valid).outcome,'failed',field);
}
assert.equal(classifyProbe({...successfulProbe,engineTrace:'Mounted font bundle'},valid).outcome,'passed');

// Verified complete BusyTeX pass transcript settles only earlier TeX notices.
// The legacy self-test and incomplete or faulty unified evidence stay strict.
{
 const pass=(log,stdout='')=>({cmd:'pdflatex main.tex',exit_code:0,texmflog:'',missfontlog:'',log,stdout,stderr:''});
 const rows=[pass('','LaTeX Warning: There were undefined references.'),pass('Output written on main.pdf')];
 const transcript=rows.map(p=>[`$ ${p.cmd}`,'EXITCODE: 0','','TEXMFLOG:',p.texmflog,'==','MISSFONTLOG:',p.missfontlog,'==','LOG:',p.log,'==','STDOUT:',p.stdout,'==','STDERR:',p.stderr,'======'].join('\n')).join('\n\n');
 const result={success:true,pdf:new Uint8Array(5),log:transcript,qualityPasses:rows};
 assert.equal(classifyProbe(result,valid).outcome,'failed');
 assert.equal(classifyProbe(result,valid,{unified:true}).outcome,'passed');
 for(const bad of [{...result,qualityPasses:null},{...result,qualityPasses:[rows[1]]},{...result,log:transcript+'\nextra'},{...result,engineTrace:'not enough memo\nry for buffer allocation'}])assert.equal(classifyProbe(bad,valid,{unified:true}).outcome,'failed');
 const tested=await runRuntimeCases({signal,pdfValid:valid,unified:true,run:async()=>result});
 assert.equal(tested.length,5);assert.ok(tested.every(x=>x.outcome==='passed'));
}

 // Runtime-specific self-tests must not dispatch unsupported Arphic or silently omit Lua.
 {
  const basic=runtimeCases('basic',{unified:true}),deep=runtimeCases('extended',{unified:true});
  assert.deepEqual(basic.map(x=>x.id),['pdf-basic','xe-basic','xe-chinese','lua-basic','lua-chinese']);
  assert.equal(deep.length,9);assert.deepEqual(deep.slice(-3).map(x=>x.id),['lua-reference','lua-bibtex','lua-book']);
  assert.ok([...basic,...deep].every(x=>!x.arphic));
  assert.equal(basic.at(-1).engine,'lualatex');
  assert.ok(basic.at(-1).files['sections/proof.tex'].includes('RHMathChildMarker'));
  assert.deepEqual(missingMarkers('lua-chinese','RHMathXeChinese 中文编译验收 RHMathChildMarker 中文证明'),[]);
  assert.deepEqual(missingMarkers('lua-book',''),missingMarkers('xe-book',''));
  const seen=[];
  const outcome=await runRuntimeCases({suite:'extended',unified:true,signal,pdfValid:valid,
   run:async item=>{seen.push(item);return {...successfulProbe}},
   extractText:async()=>fixtureText[seen.length<=6?seen.length-1:[3,4,5][seen.length-7]]});
  assert.deepEqual(seen.map(x=>x.id),deep.map(x=>x.id));
  assert.ok(outcome.every(x=>x.outcome==='passed'&&x.textVerified));
  assert.equal(runtimeCases().length,4);assert.equal(runtimeCases('extended').length,6);
 }

// Portable reports preserve a fixed category, never the private/raw diagnostic.
{
 const limit='Cannot enlarge memory, requested 603996160 bytes, but the limit is 603979776 bytes!';
 for(const [fault,kind] of [[limit,'runtime-capacity'],[nativeTrace,'native-font-runtime']]){
  for(const field of ['error','log','engineTrace'])for(const success of [false,true]){
   const report=classifyProbe({...successfulProbe,success,[field]:fault},valid,{unified:true});
   assert.equal(report.outcome,'failed');assert.equal(report.failureKind,kind);
   assert.ok(!JSON.stringify(report).includes(fault));
  }
  const rows=await runRuntimeCases({signal,pdfValid:valid,run:async()=>{throw Error(fault)}});
  assert.ok(rows.every(r=>r.outcome==='failed'&&r.failureKind===kind));
  assert.ok(!JSON.stringify(rows).includes(fault));
 }
 assert.equal(classifyProbe({success:false,error:'unknown synthetic error'},valid).failureKind,'tex-failure');
}
