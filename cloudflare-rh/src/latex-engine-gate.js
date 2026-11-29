// Siglum 0.2.2 uses one module-global Worker. Keep the entire public API operation
// exclusive, including pre-scan/network work, until it settles and the instance is unloaded.
// Cancellation discards the result immediately in the UI; the upstream promises are not abortable.
export function createEngineGate(onChange=()=>{}){
 let pending=null;
 const notify=busy=>{try{onChange(busy)}catch{}};
 return {
  get busy(){return pending!==null},
  async run(create,signal,operation){
   signal.throwIfAborted();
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
    try{await compiler?.unload()}catch{}
    if(pending===token){pending=null;notify(false)}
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
