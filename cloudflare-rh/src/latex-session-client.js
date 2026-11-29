// One ephemeral same-origin browsing context per operation. This is lifecycle isolation,
// not a security boundary; the trusted compiler script has the same origin as RHMath.
export const protocol='rhmath-latex-session-v1';
export function compileInSession(payload,{signal,onProgress=()=>{},host=window,createFrame=()=>document.createElement('iframe'),mount=frame=>document.body.append(frame),startupMs=20000}={}){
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
   if(ended||e.source!==frame.contentWindow||e.origin!==origin||e.data?.protocol!==protocol)return;
   const {type}=e.data;
   if(type==='ready'&&!started){
    started=true;clearTimeout(timer);
    try{frame.contentWindow.postMessage({protocol,type:'compile',payload},origin)}catch(error){finish(error)}
   }else if(started&&type==='progress'){try{onProgress(e.data.stage)}catch{}}
   else if(started&&type==='result'){
    const result=e.data.result;
    if(!result||typeof result.success!=='boolean'||(result.success&&!(result.pdf instanceof Uint8Array))){finish(Error('独立编译会话返回无效结果'));return}
    finish(null,result);
   }else if(started&&type==='error')finish(Error(String(e.data.message||'独立编译会话失败').slice(0,2000)));
  }
  host.addEventListener('message',message);signal.addEventListener('abort',cancel,{once:true});
  if(signal.aborted){cancel();return}
  try{
   frame.hidden=true;frame.title='独立 LaTeX 编译会话';frame.setAttribute('aria-hidden','true');
   frame.setAttribute('sandbox','allow-scripts allow-same-origin');
   // Fixed HTML only. Neither source text nor user paths are interpolated.
   frame.srcdoc='<!doctype html><meta charset="utf-8"><script type="module" src="/static/latex/session.js"></script>';
   timer=setTimeout(()=>finish(Error('独立编译会话启动超时；可关闭实验模式重试')),startupMs);
   mount(frame);
  }catch(error){finish(error)}
 });
}
