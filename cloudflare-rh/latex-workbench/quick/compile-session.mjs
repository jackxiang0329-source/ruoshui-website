import {reusableResult,passReport} from './busytex-contract.mjs';
// Conservative one-result cache, invalidated by any project generation change.
// No byte comparison, no persistent PDF storage, no reuse after reverting edits.
export const MAX_RESULT=30*1024*1024;
export function rememberResult(result,generation,valid){
 if(!valid(result)||!reusableResult(result))return null;
 const log=String(result.log||''),raw=result.synctex,passSummary=passReport(result.logs).text;
 if(!(result.pdf instanceof Uint8Array))return null;
 if(raw!=null&&!(raw instanceof Uint8Array)&&!(raw instanceof ArrayBuffer))return null;
 if(result.pdf.byteLength+(raw?.byteLength||0)+ (log.length+passSummary.length)*2>MAX_RESULT)return null;
 const sync=raw?.byteLength?(raw instanceof Uint8Array?new Uint8Array(raw):new Uint8Array(raw.slice(0))):null;
 return {generation,pdf:new Uint8Array(result.pdf),synctex:sync,log,passSummary,success:true,exitCode:0};
}
export function cachedResult(cache,generation){
 if(!cache||cache.generation!==generation)return null;
 return {...cache,pdf:cache.pdf.slice(),synctex:cache.synctex?.slice()||null};
}
export function idleScheduler({eligible,generation,run,setTimer=setTimeout,clearTimer=clearTimeout,delay=5000}){
 let timer=null,epoch=0;
 function cancel(){epoch++;if(timer!==null)clearTimer(timer);timer=null}
 function schedule(){cancel();if(!eligible())return false;const token=epoch,g=generation();timer=setTimer(()=>{if(token!==epoch)return;timer=null;if(eligible()&&generation()===g)run()},delay);return true}
 return {cancel,schedule};
}
export function needsFollowup(job,generation,enabled){return !!enabled&&!!job&&!job.cancelled&&job.snapshot.generation!==generation}

// BusyTeX 1.4.1 has a 120 s initialization inactivity timeout and 180 s compile timeout.
// The outer deadline must not consume the actual compile budget during a slow first download.
export const COMPILE_MS=typeof __RHMATH_COMPILE_MS__==='number'&&__RHMATH_COMPILE_MS__===600000?600000:180000;
export const PHASE_LIMITS=Object.freeze({probe:8000,initialize:300000,compile:COMPILE_MS+5000});
const PHASE_MESSAGES={probe:'按需资源服务预检超时（8秒）',initialize:'引擎或宏包资源初始化超时（5分钟）',compile:'引擎编译等待超时（BusyTeX 内部上限'+COMPILE_MS/60000+'分钟）'};
export function phaseDeadline(onTimeout,setTimer=setTimeout,clearTimer=clearTimeout){
 let handle=null,epoch=0;
 function stop(){epoch++;if(handle!==null)clearTimer(handle);handle=null}
 function start(phase){
  if(!Object.hasOwn(PHASE_LIMITS,phase))throw Error('未知编译阶段');
  stop();const token=epoch;
  handle=setTimer(()=>{if(token!==epoch)return;handle=null;epoch++;onTimeout(PHASE_MESSAGES[phase],phase)},PHASE_LIMITS[phase]);
 }
 return {start,stop};
}
export function compileFailure(error,phase){
 const text=String(error?.message||error);
 if(/Timeout waiting for BusyTeX worker to initialize/i.test(text))return 'BusyTeX 引擎初始化连续约2分钟无有效下载进度；请检查网络和资源文件。';
 if(/Compilation timeout/i.test(text))return 'BusyTeX 1.4.1 编译超过内部'+COMPILE_MS/60000+'分钟限制；请尝试分章编译或在本机完整 TeX Live 中运行。';
 if(phase==='probe')return '按需资源服务不可用；本次未启动编译，未自动切换本地模式：'+text;
 return text;
}
