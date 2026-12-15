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
cases['xe-eager-default']={...cases['xe-default'],lazy:false};
cases['xe-eager-filename']={...cases['xe-filename'],lazy:false};
// Diagnostic only; never a product fallback.
Object.assign(cases,xetexPrimitiveFixtures);
const otf=xetexPrimitiveFixtures['xe-primitive-otf'];
cases['xe-primitive-otf-eager']={...otf,lazy:false};
cases['xe-primitive-otf-absolute']={...otf,source:otf.source.replace('lmroman10-regular.otf','/texlive/texmf-dist/fonts/opentype/public/lm/lmroman10-regular.otf')};
cases['xe-primitive-otf-local']={...otf,source:otf.source.replace('lmroman10-regular.otf','./rhmath-probe-native.otf'),localFont:'rhmath-probe-native.otf',lazy:false};
cases['xe-primitive-ttf-local']={...cases['xe-primitive-ttf-local'],localFont:'rhmath-probe-native.ttf',lazy:false};
// Test a second addressing mode with the exact same fixture bytes. /main.tex
// is the SDK's reported main path; root visibility is tested, never assumed.
for(const id of ['xe-primitive-otf-local','xe-primitive-ttf-local']){
 const c=cases[id],path='/'+c.localFont;
 cases[id+'-absolute']={...c,source:c.source.replace('./'+c.localFont,path),localPath:path};
}
// Diagnostic only: ordinary TeX input visibility is independent of the native
// font loader. Opening a file does not establish its full bytes or explain
// failures inside FreeType, fontconfig, HarfBuzz or the WASM filesystem.
for(const id of ['xe-primitive-otf-local','xe-primitive-ttf-local','xe-primitive-otf-local-absolute','xe-primitive-ttf-local-absolute']){
 const c=cases[id],path=c.localPath||'./'+c.localFont;
 const prefix=[
  '\\immediate\\write16{RHMATH-PROBE:before-file-open}',
  '\\openin1='+path,
  '\\ifeof1',
  '\\immediate\\write16{RHMATH-PROBE:file-open-missing}',
  '\\else',
  '\\immediate\\write16{RHMATH-PROBE:file-open-visible}',
  '\\fi',
  '\\closein1',
  '\\immediate\\write16{RHMATH-PROBE:after-file-open}',
  '\\ifdefined\\filesize',
  '\\immediate\\write16{RHMATH-PROBE:file-size=\\filesize{'+path+'}}',
  '\\else',
  '\\immediate\\write16{RHMATH-PROBE:file-size=unsupported}',
  '\\fi',
  '\\ifdefined\\mdfivesum',
  '\\immediate\\write16{RHMATH-PROBE:file-md5=\\mdfivesum file {'+path+'}}',
  '\\else',
  '\\immediate\\write16{RHMATH-PROBE:file-md5=unsupported}',
  '\\fi'
 ].join('\n')+'\n';
 cases[id]={...c,source:prefix+c.source};
}
// Only fixed fixtures can request a native control; never accept user paths.
window.rhmathDirectSdkLocalSource=id=>{const c=cases[id];if(!c?.localFont)throw Error('unknown fixed native fixture');return c.source};
let live=null;
window.rhmathDirectSdkState=()=>live?{id:live.id,release:latexRuntimeRelease,phase:live.phase,lazyFS:live.lazyFS,logs:[...live.logs],errors:[...live.errors],milestones:[...live.milestones],outcome:live.outcome,fontSha256:live.fontSha256||null}:null;
window.rhmathDirectSdkProbe=async(id,fontFixture=null)=>{
 if(!Object.hasOwn(cases,id))throw Error('unknown fixed fixture');
 const c=cases[id],logs=[],errors=[],milestones=[];let compiler,phase='init';
 live={id,phase,lazyFS:c.lazy!==false,logs,errors,milestones,outcome:null};
 const onLog=v=>{const line=String(v).slice(0,800);for(const stage of ['before-file-open','file-open-missing','file-open-visible','after-file-open','before-font','after-font','after-shipout'])if(line.includes('RHMATH-PROBE:'+stage)&&!milestones.includes(stage))milestones.push(stage);logs.push(line);if(logs.length>100)logs.shift();if(/font|icu|ucnv|TeX ERR/i.test(line)){errors.push(line);if(errors.length>60)errors.shift()}};
 try{
  compiler=new SiglumCompiler({onLog,wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:'/static/latex/worker.js',jsUrl:'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false,enableLazyFS:c.lazy!==false});
  await compiler.init();phase='compile';live.phase=phase;
  const additionalFiles={};
  if(c.localFont){
   if(!fontFixture||!Array.isArray(fontFixture.bytes)||fontFixture.bytes.length<12||fontFixture.bytes.length>2*1024*1024||!fontFixture.bytes.every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw Error('missing or invalid native font fixture');
   const bytes=Uint8Array.from(fontFixture.bytes);
   const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(sha256!==fontFixture.sha256)throw Error('native font fixture SHA-256 mismatch');
   additionalFiles[c.localFont]=bytes;live.fontSha256=sha256;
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
