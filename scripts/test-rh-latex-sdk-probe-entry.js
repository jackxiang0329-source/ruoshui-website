// Original public SDK class; no RHMath engine gate, session wrapper, source planner,
// retry handler, compile cache, editor, or format-generation override.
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
// The previous logs stop in size10.clo, before document-level fontspec.
 // Probe the TeX primitives before any document class, using the existing
 // xelatex format. These are diagnostic only, never a product fallback.
for(const [id,font,marker] of [
 ['xe-primitive-tfm','cmr10','RHMathPrimitiveTFM'],
 ['xe-primitive-otf','"[lmroman10-regular.otf]"','RHMathPrimitiveOTF'],
 ['xe-primitive-family','"Latin Modern Roman"','RHMathPrimitiveFamily']
]){
 cases[id]={engine:'xelatex',marker,source:[
  '\\immediate\\write16{RHMATH-PROBE:before-font}',
  '\\font\\RHProbeFont='+font+' at 10pt\\relax',
  '\\immediate\\write16{RHMATH-PROBE:after-font}',
  '\\shipout\\hbox{\\RHProbeFont '+marker+'}',
  '\\immediate\\write16{RHMATH-PROBE:after-shipout}',
  '\\csname @@end\\endcsname'
 ].join('\n')};
}
let live=null;
window.rhmathDirectSdkState=()=>live?{id:live.id,release:latexRuntimeRelease,phase:live.phase,lazyFS:live.lazyFS,logs:[...live.logs],errors:[...live.errors],milestones:[...live.milestones],outcome:live.outcome}:null;
window.rhmathDirectSdkProbe=async(id)=>{
 if(!Object.hasOwn(cases,id))throw Error('unknown fixed fixture');
 const c=cases[id],logs=[],errors=[],milestones=[];let compiler,phase='init';
 live={id,phase,lazyFS:c.lazy!==false,logs,errors,milestones,outcome:null};
 const onLog=v=>{const line=String(v).slice(0,800);for(const stage of ['before-font','after-font','after-shipout'])if(line.includes('RHMATH-PROBE:'+stage)&&!milestones.includes(stage))milestones.push(stage);logs.push(line);if(logs.length>100)logs.shift();if(/font|icu|ucnv|TeX ERR/i.test(line)){errors.push(line);if(errors.length>60)errors.shift()}};
 try{
  compiler=new SiglumCompiler({onLog,wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:'/static/latex/worker.js',jsUrl:'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false,enableLazyFS:c.lazy!==false});
  await compiler.init();phase='compile';live.phase=phase;
  const result=await compiler.compile(c.source,{engine:c.engine,mainFile:'main.tex',additionalFiles:{},useCache:false});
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
