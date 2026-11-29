// Siglum 0.2.2 owns a module-global active worker. Its init() is not abortable;
// a cancelled init can still create a worker after unload(). Never overlap initializations.
export function createInitGate(onChange=()=>{}){
 let pending=null;
 return {
  get busy(){return pending!==null},
  async init(compiler,signal){
   signal.throwIfAborted();
   if(pending)throw Error('上一引擎仍在初始化清理，请稍后重试或保存工程后刷新。');
   const token={};pending=token;onChange(true);
   try{await compiler.init();signal.throwIfAborted()}
   finally{
    if(signal.aborted){try{compiler.unload()}catch{}}
    if(pending===token){pending=null;onChange(false)}
   }
  }
 };
}
export function engineStage(stage){
 return ({loading:'正在准备宏包与编译资源…',compiling:'TeX 引擎正在编译…',format:'正在生成格式缓存…',init:'正在初始化 TeX 引擎…'})[stage]||'引擎正在处理资源…';
}
