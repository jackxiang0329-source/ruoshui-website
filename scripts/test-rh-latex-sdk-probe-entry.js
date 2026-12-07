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
window.rhmathDirectSdkProbe=async(id)=>{
 if(!Object.hasOwn(cases,id))throw Error('unknown fixed fixture');
 const c=cases[id],logs=[],errors=[];let compiler,phase='init';
 const onLog=v=>{const line=String(v).slice(0,800);logs.push(line);if(logs.length>100)logs.shift();if(/font|icu|ucnv|TeX ERR/i.test(line)){errors.push(line);if(errors.length>60)errors.shift()}};
 try{
  compiler=new SiglumCompiler({onLog,wasmUrl:latexRuntimeOrigin+'/wasm/busytex.wasm',bundlesUrl:latexRuntimeOrigin+'/bundles',ctanProxyUrl:latexRuntimeOrigin,workerUrl:'/static/latex/worker.js',jsUrl:'/static/latex/busytex.js',xzwasmUrl:'/static/latex/xzwasm.js',enableDocCache:false,enableLazyFS:true});
  await compiler.init();phase='compile';
  const result=await compiler.compile(c.source,{engine:c.engine,mainFile:'main.tex',additionalFiles:{},useCache:false});
  return {id,release:latexRuntimeRelease,phase,success:result.success===true,error:String(result.error||'').slice(0,2000),log:String(result.log||'').slice(-16000),logs,errors,marker:c.marker,pdf:result.success&&result.pdf?Array.from(result.pdf):null};
 }catch(e){return {id,release:latexRuntimeRelease,phase,success:false,error:String(e?.message||e).slice(0,2000),logs,errors,marker:c.marker,pdf:null}}
 finally{try{await compiler?.unload()}catch{}}
};
