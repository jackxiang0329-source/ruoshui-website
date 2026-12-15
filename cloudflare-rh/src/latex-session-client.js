// One ephemeral same-origin browsing context per operation. This is lifecycle isolation,
// not a security boundary; the trusted compiler script has the same origin as RHMath.
import {CAPACITY_PREVIEW_RELEASE,CAPACITY_PRODUCTION_RELEASE,runtimeSessionQuery,sessionRuntime} from '../latex-workbench/quick/unified-runtime-pins.mjs';
import {UNIFIED_PROTOCOL,UNIFIED_BRIDGE} from '../latex-workbench/quick/unified-compile.mjs';
export const protocol='rhmath-latex-session-v1';
// Freeze the real document selection for its lifetime, including cached PDFs.
// A different profile requires a fresh navigation, not a history query change.
const documentRuntime=typeof window==='undefined'?null:sessionRuntime(window.location);
export const explicitCapacityPreview=()=>documentRuntime===CAPACITY_PREVIEW_RELEASE;
export const explicitCapacityProduction=()=>documentRuntime===CAPACITY_PRODUCTION_RELEASE;
export function compileInSession(payload,{signal,onProgress=()=>{},host=window,createFrame=()=>document.createElement('iframe'),mount=frame=>document.body.append(frame),startupMs=20000,runtime='siglum'}={}){
 if(!['siglum','busytex'].includes(runtime))throw Error('无效编译运行时');
 const unified=runtime==='busytex',expectedProtocol=unified?UNIFIED_PROTOCOL:protocol;
 const expectedRuntime=typeof window!=='undefined'&&host===window?documentRuntime:sessionRuntime(host.location);
 signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
  const frame=createFrame(),origin=host.location.origin;
  let ended=false,started=false,timer;
  function finish(error,result){
   if(ended)return;ended=true;clearTimeout(timer);
   signal.removeEventListener('abort',cancel);host.removeEventListener('message',message);
   frame.remove();if(error)reject(error);else resolve(result);
  }
  function cancel(){finish(signal.reason||new Error('已取消编译'))}
  function message(e){
   if(ended||e.source!==frame.contentWindow||e.origin!==origin||e.data?.protocol!==expectedProtocol)return;
   const {type}=e.data;
   if(type==='ready'&&!started){
    if(unified&&e.data.runtime!==expectedRuntime){finish(Error('统一引擎版本不匹配'));return}
    started=true;clearTimeout(timer);
    try{frame.contentWindow.postMessage({protocol:expectedProtocol,type:'compile',payload},origin)}catch(error){finish(error)}
   }else if(started&&type==='progress'){try{onProgress(e.data.stage)}catch{}}
   else if(started&&type==='result'){
    const result=e.data.result;
    if(!result||unified&&result.runtime!==expectedRuntime||typeof result.success!=='boolean'||(result.success&&!(result.pdf instanceof Uint8Array))){finish(Error('独立编译会话返回无效结果'));return}
    finish(null,result);
   }else if((started||unified)&&type==='error')finish(Error(String(e.data.message||'独立编译会话失败').slice(0,2000)));
  }
  host.addEventListener('message',message);signal.addEventListener('abort',cancel,{once:true});
  if(signal.aborted){cancel();return}
  try{
   frame.hidden=true;frame.title='独立 LaTeX 编译会话';frame.setAttribute('aria-hidden','true');
   frame.setAttribute('sandbox','allow-scripts allow-same-origin');
   // Fixed HTML only. Neither source text nor user paths are interpolated.
   if(unified)frame.src=UNIFIED_BRIDGE+runtimeSessionQuery(expectedRuntime);
   else frame.srcdoc='<!doctype html><meta charset="utf-8"><script type="module" src="/static/latex/session.js"></script>';
   timer=setTimeout(()=>finish(Error('独立编译会话启动超时；请检查当前同源编译服务')),startupMs);
   mount(frame);
  }catch(error){finish(error)}
 });
}
