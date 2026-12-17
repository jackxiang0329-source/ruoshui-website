// Original public SDK class; no RHMath engine gate, session wrapper, source planner,
// retry handler, compile cache, editor, or format-generation override.
import {xetexPrimitiveFixtures} from './rhmath-xetex-primitive-fixtures.mjs';
import {SiglumCompiler} from '@siglum/engine/compiler';
import {latexRuntimeOrigin,latexRuntimeRelease} from '../src/services/latexRuntime.ts';
const cases={
 'pdf-default':{engine:'pdflatex',source:'\\documentclass{article}\\begin{document}RHMathDirectPDF\\end{document}',marker:'RHMathDirectPDF'},
 'xe-default':{engine:'xelatex',source:'\\documentclass{article}\\begin{document}RHMathDirectXE\\end{document}',marker:'RHMathDirectXE'},
 'xe-filename':{engine:'xelatex',source:'\\documentclass{article}\\usepackage{fontspec}\\setmainfont{lmroman10-regular.otf}\\begin{document}RHMathDirectFile\\end{document}',marker:'RHMathDirectFile'},
 'xe-family':{engine:'xelatex',source:'\\documentclass{article}\\usepackage{fontspec}\\setmainfont{Latin Modern Roman}\\begin{document}RHMathDirectFamily\\end{document}',marker:'RHMathDirectFamily'}
};
cases['xe-ctexbook']={engine:'xelatex',source:'\\documentclass[UTF8,fontset=fandol]{ctexbook}\\usepackage{amsmath,amssymb}\\begin{document}\\chapter{数学出版}\\section{基础公式}RHMathChineseBook\\par 数学出版\\[\\int_0^1 x^2\\,dx=\\frac13\\]\\end{document}',marker:'RHMathChineseBook'};
cases['xe-eager-default']={...cases['xe-default'],lazy:false};
cases['xe-eager-filename']={...cases['xe-filename'],lazy:false};
// Diagnostic only; never a product fallback.
Object.assign(cases,xetexPrimitiveFixtures);
const otf=xetexPrimitiveFixtures['xe-primitive-otf'];
cases['xe-primitive-otf-eager']={...otf,lazy:false};
cases['xe-primitive-otf-absolute']={...otf,source:otf.source.replace('lmroman10-regular.otf','/texlive/texmf-dist/fonts/opentype/public/lm/lmroman10-regular.otf')};
cases['xe-primitive-otf-local']={...otf,source:otf.source.replace('lmroman10-regular.otf','./rhmath-probe-native.otf'),localFont:'rhmath-probe-native.otf',lazy:false};
cases['xe-primitive-ttf-local']={...cases['xe-primitive-ttf-local'],localFont:'rhmath-probe-native.ttf',lazy:false};
// Only fixed fixtures can request a native control; never accept user paths.
window.rhmathDirectSdkLocalSource=id=>{const c=cases[id];if(!c?.localFont&&id!=='xe-ctexbook')throw Error('unknown fixed native fixture');return c.source};
let live=null;
window.rhmathDirectSdkState=()=>live?{id:live.id,release:latexRuntimeRelease,phase:live.phase,lazyFS:live.lazyFS,logs:[...live.logs],errors:[...live.errors],milestones:[...live.milestones],outcome:live.outcome,fontSha256:live.fontSha256||null,fandolAssets:live.fandolAssets||null}:null;
window.rhmathDirectSdkProbe=async(id,fontFixture=null)=>{
 if(!Object.hasOwn(cases,id))throw Error('unknown fixed fixture');
 const c=cases[id],logs=[],errors=[],milestones=[];let compiler,phase='init';
 const mode=new URL(location.href).searchParams.get('icu');
 if(mode!==null&&!['control','candidate','rebuilt'].includes(mode))throw Error('invalid CI-only ICU mode');
 live={id,phase,lazyFS:c.lazy!==false,logs,errors,milestones,outcome:null};
 const onLog=v=>{const line=String(v).slice(0,800);for(const stage of ['before-font','after-font','after-shipout'])if(line.includes('RHMATH-PROBE:'+stage)&&!milestones.includes(stage))milestones.push(stage);logs.push(line);if(logs.length>100)logs.shift();if(/font|icu|ucnv|TeX ERR/i.test(line)){errors.push(line);if(errors.length>60)errors.shift()}};
 try{
  compiler=new SiglumCompiler({onLog,wasmUrl:mode?location.origin+'/static/latex/'+(mode==='rebuilt'?'icu-rebuilt.wasm':'icu-candidate.wasm'):latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:mode==='candidate'||mode==='rebuilt'?'/static/latex/worker-icu-candidate.js':'/static/latex/worker.js',jsUrl:mode==='rebuilt'?'/static/latex/icu-rebuilt.js':'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false,enableLazyFS:c.lazy!==false});
  await compiler.init();phase='compile';live.phase=phase;
  const additionalFiles={};
  if(c.localFont){
   if(!fontFixture||!Array.isArray(fontFixture.bytes)||fontFixture.bytes.length<12||fontFixture.bytes.length>2*1024*1024||!fontFixture.bytes.every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw Error('missing or invalid native font fixture');
   const bytes=Uint8Array.from(fontFixture.bytes);
   const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(sha256!==fontFixture.sha256)throw Error('native font fixture SHA-256 mismatch');
   additionalFiles[c.localFont]=bytes;live.fontSha256=sha256;
  }
  if(id==='xe-ctexbook'){
   const names=['FandolSong-Regular.otf','FandolSong-Bold.otf','FandolHei-Regular.otf','FandolHei-Bold.otf','FandolKai-Regular.otf','FandolFang-Regular.otf'];
   if(mode!=='rebuilt'||!fontFixture||Object.keys(fontFixture).length!==names.length)throw Error('missing fixed Fandol fixture');
   const verified={};
   for(const name of names){
    const expected=fontFixture[name];
    if(!expected||!Number.isSafeInteger(expected.bytes)||expected.bytes<12||expected.bytes>16*1024*1024||!/^[a-f0-9]{64}$/.test(expected.sha256))throw Error('invalid Fandol identity');
    const res=await fetch('/static/latex/icu-fandol-fixture/'+name,{redirect:'error',credentials:'omit',cache:'no-store'});
    if(!res.ok)throw Error('Fandol fixture HTTP '+res.status);
    const bytes=new Uint8Array(await res.arrayBuffer());
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(bytes.length!==expected.bytes||sha256!==expected.sha256||String.fromCharCode(...bytes.subarray(0,4))!=='OTTO')throw Error('Fandol fixture identity mismatch');
    additionalFiles[name]=bytes;verified[name]={bytes:bytes.length,sha256};
   }
   live.fandolAssets=verified;
  }
  const result=await compiler.compile(c.source,{engine:c.engine,mainFile:'main.tex',additionalFiles,useCache:false});
  live.outcome={success:result.success===true,error:String(result.error||'').slice(0,2000)};
  return {id,release:latexRuntimeRelease,phase,success:result.success===true,error:String(result.error||'').slice(0,2000),log:String(result.log||'').slice(-16000),logs,errors,marker:c.marker,pdf:result.success&&result.pdf?Array.from(result.pdf):null};
 }catch(e){live.outcome={success:false,error:String(e?.message||e).slice(0,2000)};return {id,release:latexRuntimeRelease,phase,success:false,error:live.outcome.error,logs,errors,marker:c.marker,pdf:null}}
 finally{
  // Keep cleanup observable and bounded; the Python harness always closes the context.
  live.phase='cleanup';let timer;
  try{await Promise.race([Promise.resolve().then(()=>compiler?.unload()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('SDK cleanup timeout')),5000)})]);live.phase='done'}
  catch(e){live.phase='cleanup-failed';live.errors.push(String(e?.message||e).slice(0,800));if(live.errors.length>60)live.errors.shift()}
  finally{clearTimeout(timer)}
 }
};
