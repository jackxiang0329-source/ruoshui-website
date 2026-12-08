import {createDeferredAction} from '../latex-workbench/quick/persistence.mjs';
// Exact input comparison, not an incremental TeX engine. File/Blob objects are immutable.
// Re-imported identical files intentionally miss the cache; no filename-only or timestamp-only matches.
const runtimeModes=new Set(['siglum-shared','siglum-isolated','busytex']);
export function compileRuntimeOptions(unified,isolated){
 if(typeof unified!=='boolean'||typeof isolated!=='boolean')throw Error('无效编译运行模式');
 return Object.freeze({runtimeMode:unified?'busytex':isolated?'siglum-isolated':'siglum-shared',unifiedRuntime:unified,isolated:unified||isolated});
}
// A native result has no browser runtime identity. Changing browser runtime
// must not invalidate that independent native artifact.
export function runtimeResultIsObsolete(identity,nextRuntimeMode){
 if(!runtimeModes.has(nextRuntimeMode))throw Error('无效编译运行模式');
 return runtimeModes.has(identity?.runtimeMode)&&identity.runtimeMode!==nextRuntimeMode;
}
export function compileIdentity(prepared,files,runtimeMode='siglum-shared'){
 if(!runtimeModes.has(runtimeMode))throw Error('无效编译运行模式');
 return {doc:prepared.doc,name:prepared.name,engine:prepared.engine,files:new Map(files),runtimeMode};
}
export function sameCompileInput(a,b){
 if(!a||!b||a.doc!==b.doc||a.name!==b.name||a.engine!==b.engine||!runtimeModes.has(a.runtimeMode)||a.runtimeMode!==b.runtimeMode||a.files.size!==b.files.size)return false;
 for(const [path,file] of a.files)if(!b.files.has(path)||b.files.get(path)!==file)return false;
 return true;
}
// Both the main editor and the current dependency can queue a complete-project compile.
export function idleCompileEligible({enabled,active,engineBusy,ioBusy,pendingZip,composingSource,composingChild,hidden,source}){
 return !!enabled&&!active&&!engineBusy&&!ioBusy&&!pendingZip&&!composingSource&&!composingChild&&!hidden&&typeof source==='string'&&source.trim().length>0;
}
// Inject timer functions to allow deterministic regression tests.
export function createIdleCompile({delay=4000,eligible,run,setTimer=setTimeout,clearTimer=clearTimeout}){return createDeferredAction({delay,eligible,run,setTimer,clearTimer})}

// An edit generation distinguishes the visible draft from the immutable running job.
export function resultIsCurrent(job,active,generation){return job===active&&!job.abort.signal.aborted&&job.generation===generation}
export function shouldCompileNext(job,generation,enabled){return !!enabled&&!job.abort.signal.aborted&&job.generation!==generation}

// A retained PDF for downloading is separate from eligibility to reuse a compile result.
// Starting a real attempt revokes that eligibility, even if the attempt later fails.
export function reusableCompile(cache,identity,force=false){
 return !force&&cache&&sameCompileInput(cache.identity,identity)?cache:null;
}
export const MAX_REUSE_BYTES=30*1024*1024;
export function boundedCompileRecord(identity,pdf,log,sync){
 const text=String(log||''),data=typeof sync==='string'?sync:null;
 if(!Number.isSafeInteger(pdf?.size)||pdf.size<1||pdf.size+2*text.length+2*(data?.length||0)>MAX_REUSE_BYTES)return null;
 return {identity,log:text,sync:data};
}
