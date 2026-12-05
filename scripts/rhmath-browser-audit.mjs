// Execute actual shipped default research operations through an isolated Node worker thread.
// This is a computation/record formatting audit, not browser painting or end-to-end UI timing.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {RESEARCH_PRESETS,RESEARCH_EXAMPLE_CSV,makeResearchTask,researchSummary,researchPreview} from '../cloudflare-rh/src/latex-research-console.js';
import {EXTERNAL_ENGINE_PRESETS} from '../cloudflare-rh/src/latex-research-external.js';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';

export function auditCases(local=RESEARCH_PRESETS,external=EXTERNAL_ENGINE_PRESETS){
 const cases=local.filter(x=>x.op!=='external_engine_job').map(spec=>({id:spec.op,kind:'local-computation',category:spec.category,spec}));
 for(const e of external)cases.push({id:e.job.operation,kind:'external-manifest',category:e.job.engine,spec:{op:'external_engine_job',params:{job:e.job},usesData:false},expected:e.job});
 if(new Set(cases.map(x=>x.id)).size!==cases.length)throw Error('duplicate audit operation');
 return cases;
}
const fields=spec=>Object.fromEntries(Object.entries(spec.params).map(([k,v])=>[k,Array.isArray(v)&&['columns','predictors'].includes(k)?v.join(','):typeof v==='object'?JSON.stringify(v):String(v)]));
const finite=v=>typeof v==='number'?Number.isFinite(v):Array.isArray(v)?v.every(finite):v&&typeof v==='object'?Object.values(v).every(finite):true;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function auditResearch(invoke,{cases=auditCases(),clock=()=>performance.now(),maxJobMs=5000}={}){
 if(!Number.isFinite(maxJobMs)||maxJobMs<=0)throw Error('invalid per-operation budget');
 const start=clock(),rows=[];let serial=0;
 for(const item of cases){
  const id=++serial,t=clock();let computeMs=null;
  try{
   const task=makeResearchTask(item.spec,fields(item.spec),RESEARCH_EXAMPLE_CSV,','),reply=await invoke({id,task});
   computeMs=clock()-t;
   if(!reply||reply.id!==id||reply.ok!==true)throw Error(reply?.error||'invalid worker response');
   const r=reply.result;if(!r||typeof r.scope!=='string'||!finite(r))throw Error('invalid result');
   if(item.kind==='external-manifest'){
    if(r.kind!=='external-job-manifest'||r.status!=='awaiting-external-execution'||!equal(r.manifest,item.expected))throw Error('manifest mismatch');
   }else if(r.kind==='external-job-manifest'||r.kind==='unresolved'||r.kind==='research-pipeline'&&r.failedStep!==null)throw Error('calculation not completed');
   const summary=researchSummary(r),preview=researchPreview(r);
   if(!Array.isArray(summary)||typeof preview.text!=='string')throw Error('result preview failed');
   const ms=clock()-t;
   rows.push({operation:item.id,kind:item.kind,category:item.category,status:'passed',computeMs:Math.round(computeMs*1000)/1000,totalMs:Math.round(ms*1000)/1000,resultKind:r.kind,withinBudget:ms<=maxJobMs});
  }catch(e){rows.push({operation:item.id,kind:item.kind,category:item.category,status:'failed',computeMs,totalMs:Math.round((clock()-t)*1000)/1000,error:String(e?.message||e).slice(0,300),withinBudget:false})}
 }
 const summarize=kind=>{const group=rows.filter(x=>x.kind===kind),elapsed=group.map(x=>x.totalMs).sort((a,b)=>a-b);
  return {total:group.length,passed:group.filter(x=>x.status==='passed').length,failed:group.filter(x=>x.status==='failed').length,p50Ms:elapsed[Math.ceil(elapsed.length*.5)-1]??null,p95Ms:elapsed[Math.ceil(elapsed.length*.95)-1]??null,maxMs:elapsed.at(-1)??null,slow:group.filter(x=>x.status==='passed'&&!x.withinBudget).map(x=>x.operation)};
 };
 const local=summarize('local-computation'),manifests=summarize('external-manifest');
 return {schema:'rhmath-browser-audit/1',status:rows.every(r=>r.status==='passed'&&r.withinBudget)?'passed':'failed',local,manifests,maxJobMs,wallMs:Math.round((clock()-start)*1000)/1000,rows,scope:'actual default computation and manifest generation, Node worker message roundtrip plus preview formatting; not browser rendering, arbitrary input validation, professional Python execution or deployment'};
}
export function createAuditWorker({timeoutMs=30000,workerFactory=()=>new Worker(new URL(import.meta.url),{workerData:{rhmathBrowserAudit:true}})}={}){
 let worker=null,active=null;
 const stop=()=>{const w=worker;worker=null;if(w)void w.terminate().catch(()=>{})};
 function run(message){
  if(active)return Promise.reject(Error('worker already busy'));
  if(!worker)worker=workerFactory();
  const w=worker;
  return new Promise((resolve,reject)=>{
   const finish=(err,reply)=>{if(!active||active.w!==w)return;clearTimeout(active.timer);w.off('message',onMessage);w.off('error',onError);w.off('exit',onExit);active=null;if(err){stop();reject(err)}else resolve(reply)};
   const onMessage=reply=>{if(reply?.id===message.id)finish(null,reply);else finish(Error('mismatched worker id'))};
   const onError=err=>finish(err),onExit=()=>finish(Error('worker exited'));
   active={w,timer:setTimeout(()=>finish(Error('worker timed out')),timeoutMs),abort:()=>finish(Error('worker closed'))};
   w.on('message',onMessage);w.on('error',onError);w.on('exit',onExit);
   try{w.postMessage(message)}catch(e){finish(e)}
  });
 }
 return {run,close(){if(active)active.abort();stop()}};
}
if(!isMainThread&&workerData?.rhmathBrowserAudit===true){parentPort.on('message',m=>parentPort.postMessage(executeResearchWorkerMessage(m)))}
else if(isMainThread&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const runner=createAuditWorker();try{const report=await auditResearch(runner.run);console.log(JSON.stringify(report));process.exitCode=report.status==='passed'?0:1}finally{runner.close()}
}
