// Conservative one-result cache, invalidated by any project generation change.
// No byte comparison, no persistent PDF storage, no reuse after reverting edits.
export const MAX_RESULT=30*1024*1024;
export function rememberResult(result,generation,valid){
 if(!valid(result))return null;
 const log=String(result.log||''),sync=result.synctex?.byteLength?new Uint8Array(result.synctex instanceof Uint8Array?result.synctex.slice():result.synctex.slice(0)):null;
 if(result.pdf.byteLength+(sync?.byteLength||0)+log.length*2>MAX_RESULT)return null;
 return {generation,pdf:result.pdf.slice(),synctex:sync,log,success:true,exitCode:0};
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
