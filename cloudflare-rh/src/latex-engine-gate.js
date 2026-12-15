import {nativeFontRuntimeFailure,runtimeCapacityFailure} from '../latex-workbench/quick/busytex-contract.mjs';
// Siglum 0.2.2 uses one module-global Worker. Keep the entire public API operation
// exclusive, including pre-scan/network work, until it settles and the instance is unloaded.
// Cancellation discards the result immediately in the UI; the upstream promises are not abortable.
export function createEngineGate(onChange=()=>{}){
 let pending=null,blocked=false;
 const cleanupMessage='旧引擎清理失败，当前页面禁止再次启动编译；请保存或导出工程后刷新页面。';
 const notify=busy=>{try{onChange(busy)}catch{}};
 return {
  get busy(){return pending!==null||blocked},
  get blocked(){return blocked},
  get waitMessage(){return blocked?cleanupMessage:'上一引擎仍在执行或清理，请稍后重试或保存工程后刷新。'},
  async run(create,signal,operation){
   signal.throwIfAborted();
   if(blocked)throw Error(cleanupMessage);
   if(pending)throw Error('上一引擎仍在执行或清理，请稍后重试或保存工程后刷新。');
   const token={};pending=token;notify(true);
   let compiler;
   try{
    compiler=create();
    await compiler.init();signal.throwIfAborted();
    const result=await operation(compiler,signal);
    signal.throwIfAborted();return result;
   }finally{
    // Do not unload a live worker while its callbacks may still post messages to it.
    // A rejected operation is also cleaned up before releasing the gate.
    try{await compiler?.unload()}
    catch(cause){
     // The upstream Worker is module-global. A failed unload is not proof
     // that its callbacks or memory were released. Fail closed for this page.
     blocked=true;
     throw new Error(cleanupMessage,{cause});
    }finally{
     if(pending===token){pending=null;notify(blocked)}
    }
   }
  }
 };
}
// The pinned upstream compile() calls its public generateFormat() in the background.
// RHMath creates a fresh instance per attempt; prevent that optional job from reviving
// a worker after the operation settled. Existing on-disk format/aux caches are not erased.
export function singleOperationCompiler(Base){
 return class extends Base{async generateFormat(){return null}};
}
export function engineStage(stage){
 switch(stage){
  case 'loading':return '正在准备宏包与编译资源…';
  case 'compiling':return 'TeX 引擎正在编译…';
  case 'format':return '正在生成格式缓存…';
  case 'init':return '正在初始化 TeX 引擎…';
  default:return '引擎正在处理资源…';
 }
}

// Full mounting was tested in the real browser; it did not resolve the native
// font-name failure. Retain the upstream lazy mode to avoid extra memory use.
export function engineMountOptions(engine){
 if(!['pdflatex','xelatex'].includes(engine))throw Error('不支持的主站编译引擎');
 return {enableLazyFS:true};
}
// The worker's onLog contains diagnostics not always written to the TeX .log.
// Keep a bounded tail and a separate tail of stderr records. No network upload.
export function createEngineTrace(){
 const tail=[],errors=[];let discarded=0,discardedErrors=0;
 function push(value){
  const raw=String(value??'');
  if(!raw.trim())return;
  const line=raw.length>600?raw.slice(0,300)+' … '+raw.slice(-295):raw;
  if(tail.length===64){tail.shift();discarded++}
  tail.push(line);
  if(nativeFontRuntimeFailure(raw)||runtimeCapacityFailure(raw)||/\[TeX ERR\]|fontconfig|failed to load|abort\(/i.test(raw)){
   if(errors.length===24){errors.shift();discardedErrors++}
   errors.push(line);
  }
 }
 function read(){
  if(!tail.length)return '';
  return ['[引擎回调记录（非 TeX 日志）]',...(discarded?['早期 '+discarded+' 条回调已省略']:[]),...tail,
   ...(errors.length?['[独立错误回调节选]',...(discardedErrors?['早期 '+discardedErrors+' 条错误回调已省略']:[]),...errors]:[])].join('\n');
 }
 return {push,read};
}
