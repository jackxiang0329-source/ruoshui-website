import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RESEARCH_ENGINE_VERSION,MODULES,newProject,validateProject,parseProject,importAsNew,changeProject,projectSourceOverview,projectReceiptImpact,fileReference,taskRoute,MAX_FILE_BYTES,verifyMeasurementRecord,verifyComputeRecord,runProjectWorker,executionReadiness,executeProjectTask,planProjectBatch,projectBatchResources,expandProjectBatch,createProjectBatchProposal,readProjectBatchProposal,MAX_BATCH_PROPOSAL_BYTES,verifyProjectBatchInputs,executeProjectBatch,prepareProjectHandoff,executeProjectHandoffPipeline,projectPlanningMessages,parseProjectPlanningReply,validateProjectBatchProposal,prepareProjectBatchResume,prepareProjectPipelineResume,extractProjectResult,collectProjectEvidence,verifyProjectResultBundle,prepareProjectPublicationReference,parseProjectPublicationReference,verifyProjectPublicationReference,formatProjectPublicationReport,prepareProjectPublicationReport,formatProjectPublicationTex,prepareProjectPublicationTex,formatProjectPublicationOffice,prepareProjectPublicationOffice,auditProjectSources,prepareProjectSourceRegistration,MAX_SOURCE_AUDIT_BYTES} from '../cloudflare-rh/public/research-project-core.mjs';
const id=n=>n.toString(16).padStart(32,'0'),hash=n=>n.toString(16).padStart(64,'0');
const p=newProject(id(1),'综合科研');assert.equal(p.revision,0);
const f={sha256:hash(1),name:'实验.csv',bytes:8};
const q=changeProject(p,0,{type:'add-file',file:f});assert.equal(q.revision,1);assert.equal(p.files.length,0);
assert.deepEqual(changeProject(q,1,{type:'add-file',file:{...f,name:'同内容.csv'}}),q);
assert.throws(()=>changeProject(q,1,{type:'add-file',file:{...f,bytes:9}}),/冲突/);
assert.throws(()=>changeProject(q,0,{type:'rename',title:'旧版本'}),/版本/);
const task={id:id(2),module:'research',title:'真实计算计划',inputs:[f.sha256],dependsOn:[]};
const r=changeProject(q,1,{type:'add-task',task});
const s=changeProject(r,2,{type:'add-task',task:{id:id(3),module:'latex',title:'排版计划',inputs:[],dependsOn:[task.id]}});
assert.equal(s.revision,3);assert.equal(taskRoute(task),'/research-compute.html#rhResearchConsole');
for(const command of [
 {type:'remove-file',sha256:f.sha256},{type:'remove-task',id:task.id},
 {type:'add-task',task:{...task,id:id(4),dependsOn:[id(5)]}},
 {type:'add-task',task:{...task,id:id(4),inputs:[hash(9)]}},
 {type:'add-task',task:{...task,id:id(4),module:'https://evil.invalid'}},
 {type:'add-task',task:{...task,id:id(4),status:'completed'}},
 {type:'add-task',task:{...task,id:id(4),inputs:[f.sha256,f.sha256]}},
 {type:'add-file',file:{sha256:hash(2),name:'../private',bytes:1}},
 {type:'add-file',file:{sha256:hash(2),name:'large',bytes:MAX_FILE_BYTES+1}},
 {type:'add-file',file:{...f,content:'secret'}},
 {type:'rename',title:'\n'},
 {type:'arbitrary-execute'}
])assert.throws(()=>changeProject(s,3,command));
assert.throws(()=>validateProject({...s,apiKey:'secret'}));
assert.throws(()=>validateProject({...s,files:[f,f]}));
assert.throws(()=>validateProject({...s,tasks:[...s.tasks].reverse()}));
assert.throws(()=>parseProject(' '.repeat(300000)));
assert.deepEqual(parseProject(JSON.stringify(s)),s);
const copy=importAsNew(JSON.stringify(s),id(10));assert.equal(copy.id,id(10));assert.equal(copy.revision,0);assert.deepEqual(copy.tasks,s.tasks);
const removed=changeProject(changeProject(changeProject(s,3,{type:'remove-task',id:id(3)}),4,{type:'remove-task',id:id(2)}),5,{type:'remove-file',sha256:f.sha256});assert.equal(removed.files.length,0);
const ref=await fileReference(new File(['abc'],'data.txt'));assert.equal(ref.sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.equal(ref.bytes,3);
// Atomic source registration, no-op duplicate handling and interruption.
{
 const first=new File(['abc'],'a.txt'),second=new File(['def'],'b.txt');
 const prep=await prepareProjectSourceRegistration(p,[first,second,new File(['abc'],'copy.txt')]);
 assert.equal(prep.added,2);assert.equal(prep.duplicates,1);assert.equal(prep.totalBytes,9);
 assert.equal(p.files.length,0);
 const saved=changeProject(p,0,prep.command);
 assert.equal(saved.revision,1);assert.equal(saved.files.length,2);
 const repeated=await prepareProjectSourceRegistration(saved,[first,second]);
 assert.equal(repeated.command,null);assert.equal(repeated.duplicates,2);
 assert.throws(()=>changeProject(saved,0,prep.command),/版本/);
 assert.throws(()=>changeProject(saved,1,{type:'add-files',files:[{...saved.files[0],bytes:4}]}),/冲突/);
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(prepareProjectSourceRegistration(p,[first],{signal:aborted.signal}),/取消/);
 await assert.rejects(auditProjectSources(saved,[first],{signal:aborted.signal}),/取消/);
 const interrupted=new AbortController();
 const source={name:'a.txt',size:3,arrayBuffer:async()=>{interrupted.abort();return first.arrayBuffer()}};
 await assert.rejects(prepareProjectSourceRegistration(p,[source],{signal:interrupted.signal}),/取消/);
 let reads=0;
 const huge=Array.from({length:6},(_,i)=>({name:i+'.bin',size:MAX_FILE_BYTES,arrayBuffer(){reads++;throw Error('不得读取')}}));
 await assert.rejects(prepareProjectSourceRegistration(p,huge),/128 MiB/);assert.equal(reads,0);
}
// Actual WebCrypto file hashing, with renamed originals, duplicates and missing backups.
{
 const f1=new File(['abc'],'original.txt'),f2=new File(['xyz'],'missing.txt');
 const ref1=await fileReference(f1),ref2=await fileReference(f2);
 let a=changeProject(p,0,{type:'add-file',file:ref1});a=changeProject(a,1,{type:'add-file',file:ref2});
 const before=JSON.stringify(a);
 const report=await auditProjectSources(a,[new File(['abc'],'renamed.txt'),f1,new File(['other'],'other.txt')]);
 assert.deepEqual(report.counts,{selected:3,matched:1,missing:1,unregistered:1,sizeConflicts:0,duplicates:1});
 assert.equal(report.rows[0].registeredName,'original.txt');assert.equal(report.rows[0].status,'matched');
 assert.equal(report.rows[1].duplicate,true);assert.equal(report.rows[2].status,'unregistered');
 assert.deepEqual(report.missing,[ref2]);assert.equal(report.revision,a.revision);assert.equal(report.projectId,a.id);
 assert.equal(JSON.stringify(a),before);assert.ok(!JSON.stringify(report).includes('"content"'));
 assert.equal((await auditProjectSources(a,[f1,f2])).counts.missing,0);
 const conflict=structuredClone(a);conflict.files[0].bytes++;
 assert.equal((await auditProjectSources(conflict,[f1])).counts.sizeConflicts,1);
 await assert.rejects(auditProjectSources(a,[]),/1–100/);
 await assert.rejects(auditProjectSources(a,[{name:'../bad',size:1,arrayBuffer(){throw Error('不应读取')}}]),/名称或大小/);
 const huge=Array.from({length:6},(_,i)=>({name:i+'.bin',size:MAX_FILE_BYTES,arrayBuffer(){throw Error('不应读取')}}));
 assert.ok(huge.reduce((s,f)=>s+f.size,0)>MAX_SOURCE_AUDIT_BYTES);
 await assert.rejects(auditProjectSources(a,huge),/128 MiB/);
 await assert.rejects(auditProjectSources(a,[{name:'bad.txt',size:2,async arrayBuffer(){return new Uint8Array([1]).buffer}}]),/长度/);
 console.log('共享资料原件批量摘要核验回归通过');
}
const read=p=>readFileSync(new URL('../cloudflare-rh/public/'+p,import.meta.url),'utf8');
for(const m of Object.values(MODULES)){const [route,anchor]=m.href.split('#');assert.ok(route.startsWith('/')&&!route.startsWith('//'));if(route.endsWith('.html')){const source=read(route.slice(1));if(anchor)assert.ok(source.includes('id="'+anchor+'"'),m.href)}}
assert.ok(read('research-projects.html').includes('src="/research-project-ui.mjs"'));
{
 const ui=read('research-project-ui.mjs');
 for(const id of ["source-audit-run","result-verify-all","publication-verify","publication-bundle-verify","publication-bundle","publication-office","publication-tex","publication-tex-zip","publication-report","publication-export"])assert.ok(ui.includes("$('"+id+"').onclick=()=>runCancellable(async(signal,check)=>{"),id);
 for(const marker of ["auditProjectSources(snapshot,files,{signal})","verifyProjectResultBundle(snapshot,f,{signal})","verifyProjectPublicationReference(snapshot,bundle,reference,{signal})","verifyResearchPublicationBundle(snapshot,original,delivery,{signal})","prepareProjectPublicationReference(snapshot,f,ids,{signal})","generateResearchPublicationBundle(reference.raw,{signal})","prepareProjectPublicationOffice(snapshot,f,ids,target,{signal})","prepareProjectPublicationTex(snapshot,f,ids,{signal})","prepareProjectPublicationReport(snapshot,f,ids,{signal})"])assert.ok(ui.includes(marker),marker);
 assert.ok(ui.includes("controller.signal.aborted"));
}
console.log('共享项目清单、摘要去重、依赖约束、版本冲突、保密字段及实际文件 SHA-256 回归通过；真实 IndexedDB 事务由浏览器专项验证。');

await import('../cloudflare-rh/public/research-measurement-core.js');
const spec={variables:[{name:'m',value:2,unit:'kg',u:.1},{name:'v',value:3,unit:'m/s',u:.2}],expression:{op:'mul',left:.5,right:{op:'mul',left:{var:'m'},right:{op:'pow',arg:{var:'v'},power:2}}},outputUnit:'J',correlation:null,coverageFactor:2};
const inputFile=new File([JSON.stringify(spec,null,2)],'input.json'),inputRef=await fileReference(inputFile);
const result=globalThis.RHMathMeasurement.evaluate(spec);assert.equal(result.value,9);
const record={schema:'rhmath-measurement-record/1',input:spec,result};
const file=new File([JSON.stringify(record,null,2)],'measurement.json');
const p1=changeProject(p,0,{type:'add-file',file:inputRef});
const mt={id:id(20),module:'measurement',title:'动能测量',inputs:[inputRef.sha256],dependsOn:[]};
const p2=changeProject(p1,1,{type:'add-task',task:mt});
const receipt=await verifyMeasurementRecord(p2,mt.id,file,inputFile);
assert.equal(receipt.boundInput,inputRef.sha256);assert.equal(receipt.kind,'measurement-local-recomputed/1');
const command={type:'attach-measurement',id:mt.id,receipt};
assert.throws(()=>changeProject(p2,2,{...command,receipt:{...receipt}}),/实际复算/);
const changed=changeProject(p2,2,{type:'rename',title:'新版本'});
assert.throws(()=>changeProject(changed,3,command),/版本/);
const p3=changeProject(p2,2,command);assert.equal(p3.tasks[0].receipt.recordSha256,(await fileReference(file)).sha256);
assert.equal(JSON.stringify(p3).includes('standardUncertainty'),false);
assert.equal(importAsNew(JSON.stringify(p3),id(21)).tasks[0].receipt,undefined);
assert.equal(changeProject(p3,3,{type:'clear-receipt',id:mt.id}).tasks[0].receipt,undefined);
await assert.rejects(verifyMeasurementRecord(p2,mt.id,new File([JSON.stringify({...record,result:{...result,value:99}})],'bad.json'),inputFile),/不一致/);
await assert.rejects(verifyMeasurementRecord(p2,mt.id,file,new File([JSON.stringify(spec)],'changed.json')),/摘要不一致/);
await assert.rejects(verifyMeasurementRecord(p2,mt.id,file),/JSON/);
{
 let reads=0;
 const wrong={size:inputFile.size+1,arrayBuffer(){reads++;throw Error('不得读取原件')}};
 const result={size:file.size,arrayBuffer(){reads++;return file.arrayBuffer()}};
 await assert.rejects(verifyMeasurementRecord(p2,mt.id,result,wrong),/长度不匹配/);
 assert.equal(reads,0);
 const stop=new AbortController();stop.abort();
 await assert.rejects(verifyMeasurementRecord(p2,mt.id,result,inputFile,{signal:stop.signal}),/取消/);
 assert.equal(reads,0);
 const controller=new AbortController(),interrupted={size:inputFile.size,async arrayBuffer(){const data=await inputFile.arrayBuffer();controller.abort();return data}};
 await assert.rejects(verifyMeasurementRecord(p2,mt.id,file,interrupted,{signal:controller.signal}),/取消/);
}

const p4=changeProject(p,0,{type:'add-task',task:{...mt,inputs:[]}});
assert.equal((await verifyMeasurementRecord(p4,mt.id,file)).boundInput,null);
console.log('测量真实复算、登记原件 SHA-256、篡改拒绝、版本绑定、导入清除旧摘要均通过');

const {executeMathWorkerMessage}=await import('../cloudflare-rh/src/latex-math-worker.js');
const {executeResearchWorkerMessage}=await import('../cloudflare-rh/src/latex-research-worker.js');
const {createHash}=await import('node:crypto');
const sha=s=>createHash('sha256').update(s).digest('hex');
let terminated=0;
const factory=url=>{const w={terminate(){terminated++},postMessage(message){const execute=url.endsWith('/math-worker.js')?executeMathWorkerMessage:executeResearchWorkerMessage;queueMicrotask(()=>w.onmessage?.({data:execute(message)}))}};return w};
const mathInput={op:'expand',expression:'(x+1)^3'},math=executeMathWorkerMessage({id:1,task:mathInput});assert.equal(math.ok,true);
const mathTask={id:id(31),module:'math',title:'多项式复算',inputs:[],dependsOn:[]};
const mp=changeProject(p,0,{type:'add-task',task:mathTask});
const asFile=v=>new File([JSON.stringify(v)],'result.json');
const mr=await verifyComputeRecord(mp,mathTask.id,asFile(math.value),null,{factory});
assert.equal(mr.kind,'math-local-recomputed/1');
assert.equal(changeProject(mp,1,{type:'attach-computation',id:mathTask.id,receipt:mr}).tasks[0].receipt.kind,mr.kind);
await assert.rejects(verifyComputeRecord(mp,mathTask.id,asFile({...math.value,result:{bad:true}}),null,{factory}),/不一致/);
 // A real unsupported inverse Laplace case: s is not a strictly proper rational function.
const incomplete=executeMathWorkerMessage({id:1,task:{op:'inverse_laplace_rational',numerator:['0','1'],denominator:['1']}});
assert.equal(incomplete.ok,true,incomplete.error);
assert.equal(incomplete.value.status,'unresolved');
assert.equal(incomplete.value.result.kind,'unresolved');
const {status:incompleteStatus,...withoutStatus}=incomplete.value;
assert.equal(incompleteStatus,'unresolved');
const noReplay=()=>{throw Error('不应启动计算线程')};
for(const rejected of [incomplete.value,withoutStatus,{...math.value,status:'unresolved'},{...math.value,result:{kind:'math-batch',records:[]}}]){
 await assert.rejects(verifyComputeRecord(mp,mathTask.id,asFile(rejected),null,{factory:noReplay}),/未完全返回/);
}
const rt={id:id(32),module:'research',title:'化学配平复算',inputs:[],dependsOn:[]};
const ri={op:'balance_reaction',equation:'H2 + O2 -> H2O'};
const rr=executeResearchWorkerMessage({id:1,task:ri});assert.equal(rr.ok,true,rr.error);
const rec={schema:'rhmath-research-record/1',engineVersion:RESEARCH_ENGINE_VERSION,createdAt:'2026-12-07T00:00:00Z',input:ri,inputSha256:sha(JSON.stringify(ri)),result:rr.result,resultSha256:sha(JSON.stringify(rr.result)),scope:'fixture'};
const rp=changeProject(p,0,{type:'add-task',task:rt});
const receipt2=await verifyComputeRecord(rp,rt.id,asFile(rec),null,{factory});assert.equal(receipt2.kind,'research-local-recomputed/1');
// A self-consistent but untyped worker result is not a valid research receipt.
const rejectedResearchResults=[{}, {kind:''}, {kind:' '}, {kind:123}, {kind:'unresolved'}, {kind:'external-job-manifest'}, {kind:'research-pipeline'}];
for(const result of rejectedResearchResults){
 const invalid={...rec,result,resultSha256:sha(JSON.stringify(result))};
 await assert.rejects(verifyComputeRecord(rp,rt.id,asFile(invalid),null,{factory:noReplay}),/单项已返回科研结果/);
}
const altered={...rr.result,scope:'tampered'};
await assert.rejects(verifyComputeRecord(rp,rt.id,asFile({...rec,result:altered,resultSha256:sha(JSON.stringify(altered))}),null,{factory}),/不一致/);
await assert.rejects(verifyComputeRecord(rp,rt.id,asFile({...rec,engineVersion:'research-2.7.0'}),null,{factory}),/版本/);
await assert.rejects(verifyComputeRecord(rp,rt.id,asFile({...rec,engineVersion:'research-2.8.0'}),null,{factory}),/版本/);
assert.equal(RESEARCH_ENGINE_VERSION,'research-2.9.0');
await assert.rejects(verifyComputeRecord(rp,rt.id,asFile({...rec,input:{op:'external_engine_job'}}),null,{factory}),/外部清单/);
const controller=new AbortController(),hanging=()=>({postMessage(){},terminate(){terminated++}});
const pending=runProjectWorker('math',mathInput,{factory:hanging,signal:controller.signal});controller.abort();
await assert.rejects(pending,/取消/);
await assert.rejects(runProjectWorker('research',ri,{factory:hanging,timeoutMs:1}),/超时/);
assert.equal(terminated,6);
const abortDuringFactory=new AbortController();let sentAfterCancel=0,closedAfterCancel=0;
await assert.rejects(runProjectWorker('math',mathInput,{signal:abortDuringFactory.signal,factory:()=>{abortDuringFactory.abort();return {postMessage(){sentAfterCancel++},terminate(){closedAfterCancel++}}}}),/取消/);
assert.equal(sentAfterCancel,0);assert.equal(closedAfterCancel,1);
const abortBeforeFactory=new AbortController();abortBeforeFactory.abort();
await assert.rejects(runProjectWorker('math',mathInput,{signal:abortBeforeFactory.signal,factory:()=>{sentAfterCancel++;throw Error('不应启动')}}),/取消/);
assert.equal(sentAfterCancel,0);
await assert.rejects(runProjectWorker('math',mathInput,{factory:()=>{const w={postMessage(){queueMicrotask(()=>w.onmessage?.({data:math}))},terminate(){throw Error('模拟清理异常')}};return w}}),/清理失败/);
await assert.rejects(runProjectWorker('math',mathInput,{timeoutMs:1,factory:()=>({postMessage(){},terminate(){throw Error('模拟清理异常')}})}),/超时/);
const {openProjects}=await import('../cloudflare-rh/public/research-project-store.mjs');
let lateClosed=0;const req={result:{close(){lateClosed++}}};
const blocked=openProjects({open(){return req}});req.onblocked();await assert.rejects(blocked,/阻塞/);req.onsuccess();assert.equal(lateClosed,1);
console.log('数学与科研实际引擎复算、重算指纹后的篡改拒绝、版本与外部清单阻断、线程取消及超时通过');

const mathSource=asFile(mathInput),researchSource=asFile(ri),measureSource=asFile(spec);
const [mathRef,researchRef,measureRef]=await Promise.all([mathSource,researchSource,measureSource].map(fileReference));
const planned=[{...mathTask,id:id(40),inputs:[mathRef.sha256]},{...rt,id:id(41),inputs:[researchRef.sha256],dependsOn:[id(40)]},{...mt,id:id(42),inputs:[measureRef.sha256],dependsOn:[id(41)]}];
let chain=newProject(id(44),'跨学科执行链');
const apply=(p,cmd)=>changeProject(p,p.revision,cmd);
for(const file of [mathRef,researchRef,measureRef])chain=apply(chain,{type:'add-file',file});
for(const task of planned)chain=apply(chain,{type:'add-task',task});
assert.equal(executionReadiness(chain,id(40)).ready,true);
assert.equal(executionReadiness(chain,id(41)).ready,false);
await assert.rejects(executeProjectTask(chain,id(41),researchSource,{factory}),/前序/);
await assert.rejects(executeProjectTask(chain,id(40),researchSource,{factory}),/摘要不一致/);
const first=await executeProjectTask(chain,id(40),mathSource,{factory});
assert.deepEqual(JSON.parse(first.raw),math.value);
assert.equal(first.receipt.kind,'math-local-executed/1');assert.equal(first.receipt.recordSha256,sha(first.raw));
const attach=(p,index,receipt)=>apply(p,{type:'attach-execution',id:planned[index].id,receipt});
assert.throws(()=>attach(chain,0,{...first.receipt}),/实际复算/);
assert.throws(()=>attach(apply(chain,{type:'rename',title:'已改名'}),0,first.receipt),/版本/);
chain=attach(chain,0,first.receipt);
assert.equal(executionReadiness(chain,id(41)).ready,true);
{
 const returns=result=>()=>{const w={terminate(){},postMessage(){queueMicrotask(()=>w.onmessage?.({data:{id:1,ok:true,result}}))}};return w};
 for(const result of rejectedResearchResults)
  await assert.rejects(executeProjectTask(chain,id(41),researchSource,{factory:returns(result)}),/未返回可登记/);
 // UTF-8 budget, not JavaScript UTF-16 character count.
 const oversized={kind:'synthetic',value:'中'.repeat(1000000)};
 await assert.rejects(executeProjectTask(chain,id(41),researchSource,{factory:returns(oversized)}),/科研输入或输出超限/);
}
const second=await executeProjectTask(chain,id(41),researchSource,{factory});
assert.deepEqual(JSON.parse(second.raw).result,rr.result);
assert.deepEqual(second.receipt.dependencies,[{id:id(40),recordSha256:first.receipt.recordSha256,resultSha256:first.receipt.resultSha256}]);
chain=attach(chain,1,second.receipt);
const third=await executeProjectTask(chain,id(42),measureSource);
assert.equal(JSON.parse(third.raw).result.value,9);
chain=attach(chain,2,third.receipt);
assert.equal(chain.tasks.filter(t=>t.receipt).length,3);
const tampered=structuredClone(chain);tampered.tasks[1].receipt.dependencies[0].resultSha256=hash(999);assert.throws(()=>validateProject(tampered),/摘要/);
assert.equal(importAsNew(JSON.stringify(chain),id(45)).tasks.filter(t=>t.receipt).length,0);
const repeated=await executeProjectTask(chain,id(40),mathSource,{factory});
const resetChain=attach(chain,0,repeated.receipt);
assert.equal(resetChain.tasks.filter(t=>t.receipt).length,1);assert.equal(executionReadiness(resetChain,id(42)).ready,false);
const cleared=apply(chain,{type:'clear-receipt',id:id(40)});assert.equal(cleared.tasks.filter(t=>t.receipt).length,0);
const aborted=new AbortController();aborted.abort();await assert.rejects(executeProjectTask(chain,id(40),mathSource,{factory,signal:aborted.signal}),/取消/);
const onlyReplay=await verifyComputeRecord(chain,id(40),asFile(math.value),mathSource,{factory});
const replaced=apply(chain,{type:'attach-computation',id:id(40),receipt:onlyReplay});
assert.equal(executionReadiness(replaced,id(41)).ready,false);assert.equal(replaced.tasks.filter(t=>t.receipt).length,1);
console.log('跨模块真实本机直接执行、登记输入、前序门禁、三层级联失效、陈旧提交与取消均通过');

const clean=importAsNew(JSON.stringify(chain),id(46)),allIds=planned.map(t=>t.id),allFiles=[mathSource,researchSource,measureSource];
assert.deepEqual(planProjectBatch(clean,[...allIds].reverse()).map(t=>t.id),allIds);
{
 const expanded=expandProjectBatch(clean,[allIds.at(-1)]);
 assert.deepEqual(expanded.plan.map(t=>t.id),allIds);
 assert.deepEqual(expanded.added,allIds.slice(0,-1));
 assert.deepEqual(expanded.inputs,[...new Set(expanded.plan.map(t=>t.input))]);
 const proposal=createProjectBatchProposal(clean,[...allIds].reverse());
 assert.deepEqual(proposal,{schema:'rhmath-project-batch-plan/1',projectId:clean.id,revision:clean.revision,taskIds:allIds});
 assert.deepEqual(await readProjectBatchProposal(clean,asFile(proposal)),expanded.plan);
 await assert.rejects(readProjectBatchProposal(clean,asFile({...proposal,revision:clean.revision+1})),/版本/);
 await assert.rejects(readProjectBatchProposal(clean,asFile({...proposal,extra:true})));
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(readProjectBatchProposal(clean,asFile(proposal),{signal:aborted.signal}),/取消/);
 let reads=0;
 await assert.rejects(readProjectBatchProposal(clean,{size:MAX_BATCH_PROPOSAL_BYTES+1,arrayBuffer(){reads++;throw Error('不得读取')}}));
 assert.equal(reads,0);
}

{
 const resources=projectBatchResources(clean,allIds);
 assert.deepEqual(resources.plan.map(t=>t.id),allIds);
 assert.equal(resources.totalBytes,allFiles.reduce((n,f)=>n+f.size,0));
 assert.equal(resources.inputs.length,allFiles.length);
 const p0=newProject(id(780),'输入预算');
 const oversized={sha256:hash(780),name:'large.json',bytes:12001};
 const p1=changeProject(p0,0,{type:'add-file',file:oversized});
 const p2=changeProject(p1,1,{type:'add-task',task:{id:id(781),module:'math',title:'超预算',inputs:[oversized.sha256],dependsOn:[]}});
 assert.equal(executionReadiness(p2,id(781)).ready,false);
 assert.throws(()=>projectBatchResources(p2,[id(781)]),/模块输入预算/);
 const shared={sha256:hash(782),name:'shared.json',bytes:50};
 let p3=changeProject(p0,0,{type:'add-file',file:shared});
 for(const [n,module] of [[783,'math'],[784,'research']])p3=changeProject(p3,p3.revision,{type:'add-task',task:{id:id(n),module,title:module,inputs:[shared.sha256],dependsOn:[]}});
 const r=projectBatchResources(p3,[id(783),id(784)]);
 assert.equal(r.totalBytes,50);assert.equal(r.inputs.length,1);assert.equal(r.inputs[0].maxBytes,12000);assert.deepEqual(r.inputs[0].taskIds,[id(783),id(784)]);
}

assert.throws(()=>planProjectBatch(clean,[allIds[1]]),/前序/);
assert.throws(()=>planProjectBatch(chain,[allIds[0],allIds[2]]),/前序/);
assert.throws(()=>planProjectBatch(clean,[allIds[0],allIds[0]]),/不重复/);
assert.throws(()=>planProjectBatch(clean,[id(99)]),/不存在/);
let batchState=clean,commits=0;
const saveBatch=async(projectId,revision,cmd)=>{assert.equal(projectId,batchState.id);batchState=changeProject(batchState,revision,cmd);commits++;return batchState};
await assert.rejects(executeProjectBatch(clean,allIds,allFiles.slice(0,2),{commit:saveBatch,factory}),/缺少/);
await assert.rejects(executeProjectBatch(clean,allIds,[mathSource,mathSource,measureSource],{commit:saveBatch,factory}),/重复/);
assert.equal(commits,0);
{
 const before=JSON.stringify(clean),report=await verifyProjectBatchInputs(clean,[...allIds].reverse(),[...allFiles].reverse());
 assert.deepEqual(report.taskIds,allIds);
 assert.equal(report.totalBytes,allFiles.reduce((n,f)=>n+f.size,0));
 assert.equal(report.inputs.length,allFiles.length);
 assert.equal(JSON.stringify(clean),before);
 assert.equal(commits,0);
 let reads=0;
 const tracked=allFiles.map(f=>({name:f.name,size:f.size,arrayBuffer:async()=>{reads++;return f.arrayBuffer()}}));
 const impossible={name:'wrong.json',size:Math.max(...allFiles.map(f=>f.size))+1,arrayBuffer:async()=>{reads++;throw Error('不得读取')}};
 await assert.rejects(verifyProjectBatchInputs(clean,allIds,[...tracked.slice(0,-1),impossible]),/长度|超限/);
 assert.equal(reads,0);
 const stop=new AbortController();stop.abort();
 await assert.rejects(verifyProjectBatchInputs(clean,allIds,tracked,{signal:stop.signal}),/取消/);
 assert.equal(reads,0);
 const bytes=new Uint8Array(await allFiles[0].arrayBuffer());bytes[0]^=1;
 await assert.rejects(verifyProjectBatchInputs(clean,allIds,[new File([bytes],allFiles[0].name),...allFiles.slice(1)]),/未登记/);
}
 // 即使坏原件属于末尾任务，结构性错误也必须在任何 Worker 或 CAS 之前阻断。
const badBatchInputs=[
 ['math','{broken','JSON'],
 ['math','[]','单项对象'],
 ['math','{}','缺少运算'],
 ['math',JSON.stringify({op:'sample',padding:'x'.repeat(12000)}),'模块输入预算'],
 ['research',JSON.stringify({op:'external_engine_job'}),'外部引擎'],
 ['research',JSON.stringify({op:'research_pipeline'}),'流水线'],
 ['measurement',JSON.stringify({nested:JSON.parse('['.repeat(42)+'0'+']'.repeat(42))}),'嵌套超限'],
 ['measurement',JSON.stringify({padding:'x'.repeat(200000)}),'模块输入预算']
];
for(const [module,raw,reason] of badBatchInputs){
 const invalid=new File([raw],'bad-input.json'),ref=await fileReference(invalid);
 let p=apply(clean,{type:'add-file',file:ref});
 const taskId=id(90);p=apply(p,{type:'add-task',task:{id:taskId,module,title:'末尾坏输入',inputs:[ref.sha256],dependsOn:[allIds[2]]}});
 let starts=0,writes=0;
 await assert.rejects(executeProjectBatch(p,[...allIds,taskId],[...allFiles,invalid],{factory:()=>{starts++;throw Error('不可调用')},commit:async()=>{writes++;throw Error('不可提交')}}),e=>e.message.includes('批量输入预检失败')&&e.message.includes(reason));
 assert.equal(starts,0);assert.equal(writes,0);
}
// 对实际文件接口读取一次；执行只能使用已经验过摘要的不可变快照。
let reads=0;const mutableInput={name:mathSource.name,size:mathSource.size,arrayBuffer:async()=>{reads++;if(reads>1)throw Error('不应重新读取原件');return mathSource.arrayBuffer()}};
let snapshotState=clean;const snapshotResult=await executeProjectBatch(clean,[allIds[0]],[mutableInput],{factory,commit:async(pid,rev,cmd)=>{snapshotState=changeProject(snapshotState,rev,cmd);return snapshotState}});
assert.equal(reads,1);assert.equal(snapshotResult.failure,null);assert.equal(snapshotResult.records.length,1);
const updates=[];
const batch=await executeProjectBatch(clean,[...allIds].reverse(),allFiles,{commit:saveBatch,factory,onProgress:v=>updates.push(v.id)});
assert.equal(batch.failure,null);assert.deepEqual(updates,allIds);
assert.equal(batch.records.length,3);assert.equal(commits,3);
for(const row of batch.records){assert.equal(sha(row.recordJson),row.receipt.recordSha256);assert.deepEqual(batchState.tasks.find(t=>t.id===row.id).receipt,row.receipt)}
assert.equal(JSON.parse(batch.records[2].recordJson).result.value,9);
{
 const before=JSON.stringify(batchState),root=batchState.tasks[0],down=batchState.tasks[1];
 const impact=projectReceiptImpact(batchState,[root.id]);
 assert.deepEqual(impact.receiptIds,allIds);
 assert.deepEqual(impact.downstreamReceiptIds,allIds.slice(1));
 const renamed=changeProject(batchState,batchState.revision,{type:'edit-task',id:root.id,title:'新名称',inputs:root.inputs,dependsOn:root.dependsOn});
 assert.deepEqual(renamed.tasks.map(t=>t.receipt),batchState.tasks.map(t=>t.receipt));
 assert.deepEqual(changeProject(batchState,batchState.revision,{type:'edit-task',id:root.id,title:root.title,inputs:root.inputs,dependsOn:root.dependsOn}),batchState);
 const edited=changeProject(batchState,batchState.revision,{type:'edit-task',id:root.id,title:root.title,inputs:[],dependsOn:root.dependsOn});
 assert.equal(edited.tasks.filter(t=>t.receipt).length,0);
 assert.throws(()=>changeProject(batchState,batchState.revision,{type:'edit-task',id:root.id,title:root.title,inputs:root.inputs,dependsOn:[down.id]}));
 assert.equal(JSON.stringify(batchState),before);
 const unused={sha256:hash(991),name:'unused.json',bytes:10},extra=changeProject(batchState,batchState.revision,{type:'add-file',file:unused});
 const overview=projectSourceOverview(extra);
 assert.equal(overview.unusedCount,1);assert.equal(overview.unusedBytes,10);
 assert.throws(()=>changeProject(extra,extra.revision,{type:'remove-files',sha256s:[unused.sha256,root.inputs[0]]}),/仍被任务引用/);
 const removed=changeProject(extra,extra.revision,{type:'remove-files',sha256s:[unused.sha256]});
 assert.deepEqual(removed.files,batchState.files);
}

batchState=clean;commits=0;
const failed=await executeProjectBatch(clean,allIds,allFiles,{factory,commit:async(pid,rev,cmd)=>{if(commits===1)throw Error('项目版本已变化');return saveBatch(pid,rev,cmd)}});
assert.equal(failed.records.length,1);assert.equal(failed.failure.id,allIds[1]);assert.match(failed.failure.reason,/版本/);assert.equal(commits,1);
assert.equal(batchState.tasks.filter(t=>t.receipt).length,1);
batchState=clean;commits=0;
const cancelBatch=new AbortController();
const partial=await executeProjectBatch(clean,allIds,allFiles,{factory,signal:cancelBatch.signal,commit:async(...args)=>{const result=await saveBatch(...args);cancelBatch.abort();return result}});
assert.equal(partial.records.length,1);assert.match(partial.failure.reason,/取消/);
assert.equal(commits,1);
// 从真实取消前缀恢复；不能替换原始记录、回执、项目版本、停止点或任务次序。
const resume=await prepareProjectBatchResume(batchState,asFile(partial));
assert.deepEqual(resume.taskIds,allIds.slice(1));
assert.deepEqual(validateProjectBatchProposal(batchState,resume).map(t=>t.id),allIds.slice(1));
for(const altered of [
 {...partial,revision:partial.revision+1},
 {...partial,projectId:id(99)},
 {...partial,planned:[...partial.planned].reverse()},
 {...partial,failure:{...partial.failure,id:allIds[2]}},
 {...partial,records:[{...partial.records[0],recordJson:partial.records[0].recordJson+' '}]},
 {...partial,records:[{...partial.records[0],receipt:{...partial.records[0].receipt,resultSha256:hash(99)}}]},
 {...partial,records:[]},
 {...partial,failure:null}
])await assert.rejects(prepareProjectBatchResume(batchState,asFile(altered)));
await assert.rejects(prepareProjectBatchResume(apply(batchState,{type:'rename',title:'版本变化'}),asFile(partial)),/当前项目版本/);
const oldRecord=batchState.tasks[0].receipt.recordSha256;
const resumed=await executeProjectBatch(batchState,resume.taskIds,allFiles.slice(1),{factory,commit:saveBatch});
assert.equal(resumed.failure,null);assert.equal(resumed.records.length,2);assert.equal(commits,3);
assert.equal(batchState.tasks[0].receipt.recordSha256,oldRecord);
assert.equal(batchState.tasks.filter(t=>t.receipt).length,3);
await assert.rejects(prepareProjectBatchResume(batchState,asFile(partial)),/当前项目版本/);
// Mixed math/research/measurement records from separate execution attempts.
const evidenceRows=[...partial.records,...resumed.records];
const evidenceFiles=evidenceRows.map((r,i)=>new File([r.recordJson],'record-'+i+'.json'));
const evidence=await collectProjectEvidence(batchState,[...allIds].reverse(),[...evidenceFiles].reverse());
{
 const stop=new AbortController();stop.abort();
 await assert.rejects(collectProjectEvidence(batchState,allIds,evidenceFiles,{signal:stop.signal}),/取消/);
 await assert.rejects(extractProjectResult(batchState,allIds[0],asFile(evidence),{signal:stop.signal}),/取消/);
 await assert.rejects(prepareProjectBatchResume(batchState,asFile(partial),{signal:stop.signal}),/取消/);
 let reads=0;
 const impossible={size:Math.max(...evidenceFiles.map(f=>f.size))+1,arrayBuffer(){reads++;throw Error('不得读取')}};
 const tracked=evidenceFiles.slice(0,-1).map(f=>({size:f.size,arrayBuffer(){reads++;return f.arrayBuffer()}}));
 await assert.rejects(collectProjectEvidence(batchState,allIds,[...tracked,impossible]),/长度|预算/);
 assert.equal(reads,0);
 const controller=new AbortController(),first=evidenceFiles[0];
 const interrupted={size:first.size,async arrayBuffer(){const bytes=await first.arrayBuffer();controller.abort();return bytes}};
 await assert.rejects(collectProjectEvidence(batchState,allIds,[interrupted,...evidenceFiles.slice(1)],{signal:controller.signal}),/取消/);
}

assert.equal(evidence.schema,'rhmath-project-evidence/1');
assert.deepEqual(evidence.records,evidenceRows);
assert.equal(evidence.revision,batchState.revision);
const beforeBundleCheck=JSON.stringify(batchState);
const allVerified=await verifyProjectResultBundle(batchState,asFile(evidence));
assert.equal(allVerified.schema,'rhmath-project-bundle-check/1');
assert.equal(allVerified.records.length,3);
assert.deepEqual(allVerified.records.map(r=>r.recordSha256),evidenceRows.map(r=>r.receipt.recordSha256));
assert.equal(allVerified.totalBytes,evidenceRows.reduce((n,r)=>n+r.receipt.recordBytes,0));
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
assert.ok(!JSON.stringify(allVerified).includes('recordJson'));
const publication=await prepareProjectPublicationReference(batchState,asFile(evidence),[allIds[2],allIds[0]]);
const publicationDoc=JSON.parse(publication.raw);
assert.equal(publicationDoc.schema,'rhmath-project-publication-reference/1');
assert.deepEqual(publicationDoc.records.map(r=>r.taskId),[allIds[0],allIds[2]]);
assert.deepEqual(publicationDoc.records.map(r=>r.result),[evidenceRows[0],evidenceRows[2]].map(r=>JSON.parse(r.recordJson).result));
assert.ok(publicationDoc.records.every(r=>!Object.hasOwn(r,'input')&&!Object.hasOwn(r,'recordJson')));
assert.equal(publicationDoc.includedRecords,3);
const publicationFile=new File([publication.raw],publication.name);
assert.deepEqual(parseProjectPublicationReference(publication.raw),publicationDoc);
// Fast package-level contract, no browser or TeX installation needed.
// The dependency-free preflight intentionally leaves this flag off.
if(process.argv.includes('--publication-bundle')){
 const {generateResearchPublicationBundle,verifyResearchPublicationBundle}=await import('../cloudflare-rh/src/latex-project-office.js');
 const {pack,unpack}=await import('../cloudflare-rh/src/latex-project.js');
 const result=await generateResearchPublicationBundle(publication.raw);
 const entries=await unpack(result.bytes),map=new Map(entries);
 assert.equal(entries.length,8);
 assert.equal(result.manifest.referenceSha256,sha(publication.raw));
 assert.equal(new TextDecoder().decode(map.get('reference.txt')),publication.raw);
 const makeFile=bytes=>new File([bytes],'delivery.zip');
 const verify=(bytes,project=batchState)=>verifyResearchPublicationBundle(project,asFile(evidence),makeFile(bytes));
 assert.equal((await verify(result.bytes)).files,7);
 // A harmless ZIP repack can change container bytes without changing OOXML.
 // Recompute the manifest for that container, then require full member equality.
 const docxParts=await unpack(map.get('report.docx'));
 const repackedDocx=pack([...docxParts].reverse());
 const repackedManifest=JSON.parse(new TextDecoder().decode(map.get('delivery.json')));
 const docxRow=repackedManifest.files.find(r=>r.name==='report.docx');
 docxRow.bytes=repackedDocx.length;docxRow.sha256=sha(repackedDocx);
 const repacked=pack(entries.map(([p,b])=>[p,p==='report.docx'?repackedDocx:p==='delivery.json'?new TextEncoder().encode(JSON.stringify(repackedManifest)):b]));
 assert.equal((await verify(repacked)).files,7);
 assert.equal((await verify(pack([...entries].reverse()))).files,7);

 assert.equal((await verify(result.bytes,apply(batchState,{type:'rename',title:'历史出版包'}))).files,7);
 await assert.rejects(verify(result.bytes,apply(batchState,{type:'clear-receipt',id:allIds[0]})));
 const enc=new TextEncoder(),dec=new TextDecoder();
 async function change(name,value,rehash){
  const m=JSON.parse(dec.decode(map.get('delivery.json')));
  if(rehash){const row=m.files.find(r=>r.name===name);row.bytes=value.length;row.sha256=sha(value)}
  return pack(entries.map(([p,b])=>[p,p===name?value:p==='delivery.json'?enc.encode(JSON.stringify(m)):b]));
 }
 const altered=enc.encode(dec.decode(map.get('report.html'))+' ');
 await assert.rejects(verify(await change('report.html',altered,false)),/文件摘要不一致/);
 await assert.rejects(verify(await change('report.html',altered,true)),/HTML 或 TeX/);
 await assert.rejects(verify(await change('report.docx',map.get('report.xlsx'),true)),/Office 内容/);
 await assert.rejects(verify(pack(entries.filter(([p])=>p!=='report.xlsx'))),/成员/);
 const forgedScope=entries.map(([p,b])=>[p,p==='delivery.json'?enc.encode(JSON.stringify({...JSON.parse(dec.decode(b)),scope:'已获数字签名及全部出版验收'})):b]);
 await assert.rejects(verify(pack(forgedScope)),/摘要清单无效/);
 const inner=await unpack(map.get('latex-project.zip'));
 const changedProfile=inner.map(([p,b])=>[p,p==='rhmath-project.json'?enc.encode(JSON.stringify({...JSON.parse(dec.decode(b)),engine:'pdflatex'})):b]);
 await assert.rejects(verify(await change('latex-project.zip',pack(changedProfile),true)),/内层工程/);
 assert.equal(JSON.stringify(batchState),beforeBundleCheck);
 console.log('PASS: unified publication package fast contract, historical receipts, rehashed tampering and project unchanged');
}
const checkedPublication=await verifyProjectPublicationReference(batchState,asFile(evidence),publicationFile);
{
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(verifyProjectPublicationReference(batchState,asFile(evidence),publicationFile,{signal:aborted.signal}),/取消/);
 await assert.rejects(prepareProjectPublicationReference(batchState,asFile(evidence),allIds.slice(0,1),{signal:aborted.signal}),/取消/);
 const controller=new AbortController(),source=asFile(evidence);
 const interrupted={size:source.size,arrayBuffer:async()=>{const bytes=await source.arrayBuffer();controller.abort();return bytes}};
 await assert.rejects(verifyProjectResultBundle(batchState,interrupted,{signal:controller.signal}),/取消/);
}

assert.equal(checkedPublication.records,2);
assert.equal(checkedPublication.referenceSha256,sha(publication.raw));
const printable=await prepareProjectPublicationReport(batchState,asFile(evidence),[allIds[2],allIds[0]]);
assert.equal(printable.referenceSha256,sha(publication.raw));
const wordReport=await prepareProjectPublicationOffice(batchState,asFile(evidence),[allIds[2],allIds[0]],'docx');
const excelReport=await prepareProjectPublicationOffice(batchState,asFile(evidence),[allIds[2],allIds[0]],'xlsx');
assert.equal(wordReport.referenceSha256,sha(publication.raw));assert.equal(excelReport.referenceSha256,sha(publication.raw));
const assembled=new Map();
for(const sheet of excelReport.spec.sheets.slice(1))for(const [task,seq,chunk] of sheet.rows.slice(1)){const list=assembled.get(task)||[];assert.equal(seq,list.length+1);list.push(chunk.slice(6));assembled.set(task,list)}
assert.deepEqual([...assembled].map(([task,list])=>[task,JSON.parse(list.join(''))]),publicationDoc.records.map(r=>[r.taskId,r.result]));
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
const hostileOffice={...publicationDoc,records:[{...publicationDoc.records[0],result:{text:'=HYPERLINK("https://fixture.example") & <xml> 中文 😀 \u202e',data:'😀'.repeat(700)}},publicationDoc.records[1]]};
const hostileSheet=await formatProjectPublicationOffice(JSON.stringify(hostileOffice),'xlsx');
const hostileChunks=hostileSheet.spec.sheets.slice(1).flatMap(s=>s.rows.slice(1)).filter(r=>r[0]===hostileOffice.records[0].taskId).map(r=>r[2].slice(6));
assert.deepEqual(JSON.parse(hostileChunks.join('')),hostileOffice.records[0].result);
assert.ok(hostileSheet.spec.sheets.slice(1).flatMap(s=>s.rows.slice(1)).every(r=>typeof r[2]==='string'&&r[2].startsWith('JSON: ')&&r[2].length<=406));
// Office 客户端的 OOXML 字符转义标记不得吞掉科研原始文字。
const officeEscapeValue={_x0041_:'_x005f_x0042_ _X00af_ _xD800_',data:'a'.repeat(393)+'_x0043_'+'😀'.repeat(510)};
const officeEscapeReference={...publicationDoc,records:[{...publicationDoc.records[0],result:officeEscapeValue},publicationDoc.records[1]]};
for(const kind of ['docx','xlsx']){
 const {spec}=await formatProjectPublicationOffice(JSON.stringify(officeEscapeReference),kind);
 const parts=kind==='docx'?spec.blocks.slice(spec.blocks.findIndex(b=>b.text.startsWith('结果 1')),spec.blocks.findIndex(b=>b.text.startsWith('结果 2'))).filter(b=>b.text.startsWith('JSON ')).map(b=>b.text.slice(b.text.indexOf(': ')+2)):spec.sheets.slice(1).flatMap(s=>s.rows.slice(1)).filter(r=>r[0]===officeEscapeReference.records[0].taskId).map(r=>r[2].slice(6));
 assert.ok(parts.length>1);
 const raw=parts.join('');
 assert.ok(!/_x[0-9a-f]{4}_/i.test(raw));
 assert.deepEqual(JSON.parse(raw),officeEscapeValue);
}
const presentation=await prepareProjectPublicationOffice(batchState,asFile(evidence),[allIds[2],allIds[0]],'pptx');
assert.equal(presentation.referenceSha256,sha(publication.raw));
assert.match(presentation.name,/\.pptx$/);
assert.equal(presentation.spec.slides.length,publicationDoc.records.length+2);
assert.ok(presentation.spec.slides[0].bullets.some(b=>b.includes('不含结果正文')));
for(const [i,r] of publicationDoc.records.entries()){
 const slide=presentation.spec.slides[i+2];
 assert.ok(slide.bullets.includes('任务：'+r.taskId));
 assert.equal(slide.bullets.slice(2,4).map(b=>b.split('：')[1]).join(''),r.recordSha256);
}
const presentationWithHostile=await formatProjectPublicationOffice(JSON.stringify(officeEscapeReference),'pptx');
assert.ok(!JSON.stringify(presentationWithHostile.spec).includes('_x0041_'));
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
await assert.rejects(formatProjectPublicationOffice(publication.raw,'pdf'),/仅支持/);
const texReport=await prepareProjectPublicationTex(batchState,asFile(evidence),[allIds[2],allIds[0]]);
assert.equal(texReport.referenceSha256,sha(publication.raw));
assert.match(texReport.name,/\.tex$/);
assert.ok(texReport.tex.includes('\\documentclass[UTF8,fontset=fandol,a4paper,11pt]{ctexart}'));
assert.equal((await prepareProjectPublicationTex(batchState,asFile(evidence),[allIds[0],allIds[2]])).tex,texReport.tex);
const badTexReference={...publicationDoc,records:[{...publicationDoc.records[0],result:{text:'\\end{document}\\input{evil} % # $ & ^ _ ~ 中文 😀 \u202e'}},publicationDoc.records[1]]};
const escapedTex=await formatProjectPublicationTex(JSON.stringify(badTexReference));
assert.equal(escapedTex.tex.split('\\end{document}').length,2);
assert.ok(!escapedTex.tex.includes('\\input{evil}')&&!escapedTex.tex.includes('中文 😀')&&!escapedTex.tex.includes('\u202e'));
assert.ok(escapedTex.tex.includes('\\char92\\relax{}')&&escapedTex.tex.includes('\\char123\\relax{}'));
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
assert.match(printable.name,/\.html$/);
assert.ok(printable.html.includes(publicationDoc.records[0].recordSha256)&&printable.html.includes(publicationDoc.records[1].recordSha256));
assert.match(printable.html,/不独立认证来源、数学正确性/);
assert.match(printable.html,/default-src 'none'/);
assert.equal((await prepareProjectPublicationReport(batchState,asFile(evidence),[allIds[0],allIds[2]])).html,printable.html);
const injected={...publicationDoc,records:[{...publicationDoc.records[0],result:{text:'</pre><script>alert(1)</script><img src="https://fixture.example/a"> & \u202e'}},publicationDoc.records[1]]};
const inert=await formatProjectPublicationReport(JSON.stringify(injected));
assert.ok(!inert.html.includes('<script>')&&!inert.html.includes('<img src='));
assert.match(inert.html,/&lt;\/pre&gt;&lt;script&gt;/);
assert.ok(inert.html.includes('\\u202e')&&!inert.html.includes('\u202e'));
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
assert.equal((await verifyProjectPublicationReference(apply(batchState,{type:'rename',title:'出版复核历史版本'}),asFile(evidence),publicationFile)).records,2);
const tamperedReference={...publicationDoc,records:[{...publicationDoc.records[0],result:{fabricated:true}},publicationDoc.records[1]]};
await assert.rejects(verifyProjectPublicationReference(batchState,asFile(evidence),asFile(tamperedReference)),/内容与当前回执/);
await assert.rejects(verifyProjectPublicationReference(batchState,asFile(evidence),asFile({...publicationDoc,projectRevision:batchState.revision+1})),/项目或版本/);
await assert.rejects(verifyProjectPublicationReference(apply(batchState,{type:'clear-receipt',id:allIds[0]}),asFile(evidence),publicationFile),/当前有效/);
assert.match(publication.name,/\.txt$/);
assert.equal(JSON.stringify(batchState),beforeBundleCheck);
await assert.rejects(prepareProjectPublicationReference(batchState,asFile(evidence),[allIds[0],allIds[0]]),/不同/);
await assert.rejects(prepareProjectPublicationReference(batchState,asFile(partial),[allIds[1]]),/没有全部/);
const oldVerified=await verifyProjectResultBundle(batchState,asFile(partial));
assert.equal(oldVerified.records.length,1);assert.equal(oldVerified.plannedCount,3);assert.equal(oldVerified.reportedFailure,true);
assert.ok(oldVerified.bundleRevision<oldVerified.revision);
const nonSelectedTamper={...evidence,records:[evidence.records[0],{...evidence.records[1],recordJson:evidence.records[1].recordJson+' '},evidence.records[2]]};
assert.equal((await extractProjectResult(batchState,allIds[0],asFile(nonSelectedTamper))).raw,evidence.records[0].recordJson);
await assert.rejects(verifyProjectResultBundle(batchState,asFile(nonSelectedTamper)),/摘要不一致/);
await assert.rejects(prepareProjectPublicationReference(batchState,asFile(nonSelectedTamper),[allIds[0]]),/摘要不一致/);
await assert.rejects(prepareProjectPublicationReport(batchState,asFile(nonSelectedTamper),[allIds[0]]),/摘要不一致/);
await assert.rejects(prepareProjectPublicationTex(batchState,asFile(nonSelectedTamper),[allIds[0]]),/摘要不一致/);
await assert.rejects(prepareProjectPublicationOffice(batchState,asFile(nonSelectedTamper),[allIds[0]],'docx'),/摘要不一致/);
await assert.rejects(verifyProjectResultBundle(apply(batchState,{type:'clear-receipt',id:allIds[0]}),asFile(evidence)),/当前有效/);
await assert.rejects(verifyProjectResultBundle(batchState,asFile({...evidence,projectId:id(199)})),/项目或版本/);
await assert.rejects(verifyProjectResultBundle(batchState,asFile({...evidence,records:[evidence.records[0],evidence.records[0]]})),/重复/);
for(const row of evidenceRows)assert.equal((await extractProjectResult(batchState,row.id,asFile(evidence))).raw,row.recordJson);
for(const files of [evidenceFiles.slice(1),[evidenceFiles[0],evidenceFiles[0],evidenceFiles[2]],[new File([evidenceRows[0].recordJson+' '],'altered.json'),...evidenceFiles.slice(1)]])
 await assert.rejects(collectProjectEvidence(batchState,allIds,files));
await assert.rejects(collectProjectEvidence(batchState,[allIds[0],allIds[0]],evidenceFiles),/不同/);
await assert.rejects(collectProjectEvidence(apply(batchState,{type:'clear-receipt',id:allIds[0]}),allIds,evidenceFiles),/有效/);
await assert.rejects(extractProjectResult(batchState,allIds[0],asFile({...evidence,records:[evidence.records[0],evidence.records[0]]})),/重复/);
const extractedBatch=await extractProjectResult(batchState,allIds[0],asFile(partial));
assert.equal(extractedBatch.raw,partial.records[0].recordJson);
assert.equal(extractedBatch.revision,batchState.revision);
assert.equal((await extractProjectResult(batchState,allIds[1],asFile(resumed))).raw,resumed.records[0].recordJson);
await assert.rejects(extractProjectResult(batchState,allIds[1],asFile(partial)),/没有所选任务/);
for(const altered of [
 {...partial,projectId:id(199)},
 {...partial,revision:batchState.revision+1},
 {...partial,planned:[...partial.planned].reverse()},
 {...partial,records:[{...partial.records[0],recordJson:partial.records[0].recordJson+' '}]},
 {...partial,records:[{...partial.records[0],receipt:{...partial.records[0].receipt,resultSha256:hash(199)}}]}
])await assert.rejects(extractProjectResult(batchState,allIds[0],asFile(altered)));
await assert.rejects(extractProjectResult(apply(batchState,{type:'clear-receipt',id:allIds[0]}),allIds[0],asFile(partial)),/直接执行回执/);
console.log('批量拓扑顺序、全量原件预检、逐项CAS、失败保留前缀、取消及精确结果摘要通过');

const sampleTask={op:'sample',expression:'x^2',lower:'0',upper:'2',samples:3};
const cleanTask={op:'data_clean',csv:'x,y\n1,2\n1,2\n2,4\n3,6',delimiter:',',columns:['x','y'],dropMissing:true,dropDuplicates:true};
let transfer=newProject(id(60),'成果数据交接');
for(const [index,module,input] of [[61,'math',sampleTask],[62,'research',cleanTask]]){
 const original=asFile(input),ref=await fileReference(original);
 transfer=apply(transfer,{type:'add-file',file:ref});
 transfer=apply(transfer,{type:'add-task',task:{id:id(index),module,title:'上游 '+module,inputs:[ref.sha256],dependsOn:[]}});
 const outcome=await executeProjectTask(transfer,id(index),original,{factory});
 transfer=apply(transfer,{type:'attach-execution',id:id(index),receipt:outcome.receipt});
 const sourceFile=new File([outcome.raw],'source.json');
 const options={adapter:module==='math'?'math-samples-describe':'research-clean-describe',columns:module==='math'?[]:['y'],taskId:id(index+2),title:'派生统计 '+module};
 await assert.rejects(prepareProjectHandoff(transfer,id(index),asFile({result:{}}),options),/摘要不一致/);
 if(module==='research'){
  const mutable={...options,columns:['y']};
  const changingFile={size:sourceFile.size,arrayBuffer:async()=>{mutable.columns[0]='x';return sourceFile.arrayBuffer()}};
  const frozen=await prepareProjectHandoff(transfer,id(index),changingFile,mutable);
  assert.deepEqual(JSON.parse(frozen.raw).columns,['y']);
 }
 const derived=await prepareProjectHandoff(transfer,id(index),sourceFile,options);
 assert.throws(()=>apply(transfer,{...derived.command}),/实际成果/);
 assert.throws(()=>apply(apply(transfer,{type:'rename',title:'已修改'}),derived.command),/当前版本/);
 if(module==='math')assert.equal(JSON.parse(derived.raw).csv,'x,y\n0,0\n1,1\n2,4');
 else assert.equal(JSON.parse(derived.raw).csv,'x,y\n1,2\n2,4\n3,6');
 transfer=apply(transfer,derived.command);
 assert.equal(executionReadiness(transfer,id(index+2)).ready,true);
 assert.throws(()=>planProjectBatch(transfer,[id(index),id(index+2)]),/重跑/);
 const downstream=await executeProjectTask(transfer,id(index+2),new File([derived.raw],'derived.json'),{factory});
 const output=JSON.parse(downstream.raw).result;
 assert.equal(output.kind,'descriptive-statistics');
 assert.equal(output.columns.at(-1).n,3);
 assert.ok(Math.abs(output.columns.at(-1).mean-(module==='math'?5/3:4))<1e-12);
 transfer=apply(transfer,{type:'attach-execution',id:id(index+2),receipt:downstream.receipt});
 const stale=apply(transfer,{type:'clear-receipt',id:id(index)});
 assert.equal(executionReadiness(stale,id(index+2)).ready,false);
 assert.equal(stale.tasks.find(t=>t.id===id(index+2)).receipt,undefined);
 assert.throws(()=>planProjectBatch(stale,[id(index+2)]),/过期/);
 const copied=importAsNew(JSON.stringify(transfer),id(70));
 assert.equal(copied.tasks.find(t=>t.id===id(index+2)).handoff.sourceRecordSha256,'0'.repeat(64));
 assert.equal(executionReadiness(copied,id(index+2)).ready,false);
}
console.log('数学采样与科研清洗真实数据交接、实际统计执行、摘要防篡改、原子登记与上游失效通过');

for(const [i,module,input,adapter,columns,kind] of [
 [80,'math',sampleTask,'math-samples-describe',[],'descriptive-statistics'],
 [81,'research',cleanTask,'research-clean-describe',['y'],'descriptive-statistics'],
 [84,'math',sampleTask,'math-samples-integrate',[],'experimental-trapezoid-integral'],
 [85,'research',cleanTask,'research-clean-correlate',['x','y'],'correlation-matrix'],
 [88,'math',sampleTask,'math-samples-correlate',[],'correlation-matrix'],
 [89,'research',cleanTask,'research-clean-integrate',['x','y'],'experimental-trapezoid-integral']
]){
 const src=asFile(input),ref=await fileReference(src),sourceId=id(i),targetId=id(i+2);
 let initial=newProject(id(i+10),'自动流水线');
 initial=apply(initial,{type:'add-file',file:ref});initial=apply(initial,{type:'add-task',task:{id:sourceId,module,title:'原始任务',inputs:[ref.sha256],dependsOn:[]}});
 const config={adapter,columns,taskId:targetId,title:'下游分析'};
 let state=initial,count=0;
 const persist=async(pid,rev,command)=>{assert.equal(pid,state.id);state=changeProject(state,rev,command);count++;return state};
 await assert.rejects(executeProjectHandoffPipeline(initial,sourceId,asFile(mathInput),config,{commit:persist,factory}),/流水线仅支持|摘要不一致/);
 if(module==='research'&&(kind==='correlation-matrix'||kind==='experimental-trapezoid-integral')){
  for(const invalid of [['x'],['x','x'],['x','absent'],...(kind==='experimental-trapezoid-integral'?[['x','y','z']]:[])]){
   await assert.rejects(executeProjectHandoffPipeline(initial,sourceId,src,{...config,columns:invalid},{commit:persist,factory}),/数值列|不在清洗任务选列/);
  }
 }
 assert.equal(count,0);
 const mutable={...config,columns:[...config.columns]};
 const output=await executeProjectHandoffPipeline(initial,sourceId,src,mutable,{commit:persist,factory,onProgress:()=>{
  mutable.taskId=id(999);mutable.title='异步修改';mutable.adapter='invalid';
  mutable.columns.splice(0,mutable.columns.length,'absent');
 }});
 assert.equal(output.adapter,adapter);
 assert.equal(output.derived.taskId,targetId);
 assert.equal(state.tasks.find(t=>t.id===targetId).title,config.title);
 assert.equal(output.failure,null);assert.equal(count,3);assert.equal(output.records.length,2);
 assert.equal(output.derived.file.sha256,sha(output.derived.inputJson));
 for(const row of output.records)assert.equal(row.receipt.recordSha256,sha(row.recordJson));
 const result=JSON.parse(output.records[1].recordJson).result;
 assert.equal(result.kind,kind);
 if(kind==='descriptive-statistics')assert.ok(Math.abs(result.columns.at(-1).mean-(module==='math'?5/3:4))<1e-12);
 if(kind==='experimental-trapezoid-integral'){
  if(module==='math'){assert.equal(result.integral,3);assert.deepEqual(result.points,[[0,0],[1,.5],[2,3]])}
  else{assert.equal(result.integral,8);assert.deepEqual(result.points,[[1,0],[2,3],[3,8]])}
 }
 if(kind==='correlation-matrix'){assert.equal(result.n,3);assert.equal(result.method,'pearson');const expected=module==='math'?Math.sqrt(12/13):1;assert.ok(Math.abs(result.matrix[0][1]-expected)<1e-12)}
 assert.equal(state.tasks.find(t=>t.id===targetId).receipt.dependencies[0].id,sourceId);
 const renamed=apply(state,{type:'rename',title:'仅修改名称'});
 for(const row of output.records){
  const item=await extractProjectResult(renamed,row.id,asFile(output));
  assert.equal(item.raw,row.recordJson);assert.equal(sha(item.raw),row.receipt.recordSha256);
 }
 const sourceOnly=await extractProjectResult(renamed,sourceId,asFile({...output,records:[output.records[0],{...output.records[1],recordJson:'{}'}]}));
 assert.equal(sourceOnly.raw,output.records[0].recordJson); // other record is not authenticated
 await assert.rejects(extractProjectResult(renamed,targetId,asFile({...output,records:[output.records[0],{...output.records[1],recordJson:'{}'}]})),/摘要不一致/);
 const cleared=apply(state,{type:'clear-receipt',id:sourceId});
 assert.equal(executionReadiness(cleared,targetId).ready,false);
 await assert.rejects(extractProjectResult(cleared,targetId,asFile(output)),/直接执行回执/);
 state=initial;count=0;
 const failed=await executeProjectHandoffPipeline(initial,sourceId,src,config,{factory,commit:async(...args)=>{if(count===2)throw Error('版本冲突');return persist(...args)}});
 assert.equal(failed.records.length,1);assert.equal(failed.failure.stage,'downstream');assert.equal(failed.derived.taskId,targetId);assert.equal(state.tasks.find(t=>t.id===targetId).receipt,undefined);
 const recovered=await prepareProjectPipelineResume(state,asFile(failed));
 {const stop=new AbortController();stop.abort();await assert.rejects(prepareProjectPipelineResume(state,asFile(failed),{signal:stop.signal}),/取消/)}
 assert.deepEqual(recovered.proposal.taskIds,[targetId]);assert.equal(recovered.raw,failed.derived.inputJson);
 for(const altered of [
  {...failed,revision:failed.revision+1},
  {...failed,projectId:id(200)},
  {...failed,failure:null},
  {...failed,failure:{...failed.failure,stage:'handoff'}},
  {...failed,records:[{...failed.records[0],recordJson:failed.records[0].recordJson+' '}]},
  {...failed,records:[{...failed.records[0],receipt:{...failed.records[0].receipt,recordSha256:hash(200)}}]},
  {...failed,derived:{...failed.derived,inputJson:failed.derived.inputJson+' '}},
  {...failed,derived:{...failed.derived,taskId:sourceId}}
 ])await assert.rejects(prepareProjectPipelineResume(state,asFile(altered)));
 const upstreamSha=state.tasks.find(t=>t.id===sourceId).receipt.recordSha256;
 const retry=await executeProjectBatch(state,recovered.proposal.taskIds,[new File([recovered.raw],recovered.file.name)],{factory,commit:persist});
 assert.equal(retry.failure,null);assert.equal(retry.records.length,1);assert.equal(count,3);
 assert.equal(state.tasks.find(t=>t.id===sourceId).receipt.recordSha256,upstreamSha);
 assert.equal(JSON.parse(retry.records[0].recordJson).result.kind,kind);
 await assert.rejects(prepareProjectPipelineResume(state,asFile(failed)),/当前项目版本/);
 await assert.rejects(prepareProjectPipelineResume(state,asFile({...failed,revision:state.revision})),/任务状态/);
 state=initial;count=0;const abort=new AbortController();
 const cancelled=await executeProjectHandoffPipeline(initial,sourceId,src,config,{factory,signal:abort.signal,commit:async(...args)=>{const saved=await persist(...args);abort.abort();return saved}});
 assert.equal(cancelled.records.length,1);assert.equal(cancelled.failure.stage,'handoff');assert.equal(cancelled.derived,null);
}
console.log('六条一键流水线、真实结果、列校验、源数据摘要、上游失效、失败前缀和取消通过');

const messages=projectPlanningMessages(clean,'先完成数学和科研任务');
assert.equal(messages.length,2);assert.ok(!messages[1].content.includes(mathRef.sha256)&&!messages[1].content.includes(mathRef.name));
const proposal=parseProjectPlanningReply(clean,JSON.stringify({taskIds:[allIds[1],allIds[0]]}));
assert.deepEqual(proposal.taskIds,allIds.slice(0,2));
assert.deepEqual(validateProjectBatchProposal(clean,proposal).map(t=>t.id),allIds.slice(0,2));
assert.throws(()=>parseProjectPlanningReply(clean,JSON.stringify({taskIds:[allIds[1]]})),/前序/);
assert.throws(()=>parseProjectPlanningReply(clean,JSON.stringify({taskIds:[allIds[0]],code:'run'})),/格式/);
assert.throws(()=>parseProjectPlanningReply(clean,JSON.stringify({taskIds:[]})),/没有提出/);
assert.throws(()=>validateProjectBatchProposal(apply(clean,{type:'rename',title:'变更'}),proposal),/当前项目版本/);
assert.throws(()=>validateProjectBatchProposal(clean,{...proposal,projectId:id(99)}),/当前项目版本/);
console.log('AI任务编排元数据最小化、模型输出白名单、依赖检查与版本绑定通过');

// A genuine data-cleaning task can produce a valid result larger than the
// publication attachment budget. Never silently truncate its dataset.
const largeCsv=['x,y',...Array.from({length:400},(_,i)=>i+','+'数'.repeat(100)+i)].join('\n');
const largeInput=asFile({op:'data_clean',csv:largeCsv,delimiter:',',columns:['x','y'],dropMissing:true,dropDuplicates:true});
let largeProject=newProject(id(230),'出版预算');
const largeRef=await fileReference(largeInput),largeTask=id(231);
largeProject=apply(largeProject,{type:'add-file',file:largeRef});
largeProject=apply(largeProject,{type:'add-task',task:{id:largeTask,module:'research',title:'大表格',inputs:[largeRef.sha256],dependsOn:[]}});
const largeOutput=await executeProjectTask(largeProject,largeTask,largeInput,{factory});
largeProject=apply(largeProject,{type:'attach-execution',id:largeTask,receipt:largeOutput.receipt});
const largeEvidence=await collectProjectEvidence(largeProject,[largeTask],[new File([largeOutput.raw],'large-result.json')]);
assert.equal((await verifyProjectResultBundle(largeProject,asFile(largeEvidence))).records.length,1);
await assert.rejects(prepareProjectPublicationReference(largeProject,asFile(largeEvidence),[largeTask]),/超过80 KiB/);
console.log('大表格原始归档仍可核验；出版参考预算超限时拒绝而非截断。');


const {projectWorkflowView}=await import('../cloudflare-rh/public/research-project-core.mjs');
const workflow=projectWorkflowView(clean,proposal);
assert.equal(workflow.total,clean.tasks.length);assert.equal(workflow.selected,2);
const nodes=workflow.levels.flat();
assert.equal(nodes.length,clean.tasks.length);
assert.deepEqual(nodes.filter(n=>n.selected).map(n=>n.id),allIds.slice(0,2));
assert.equal(nodes.find(n=>n.id===allIds[1]).dependsOn.includes(nodes.find(n=>n.id===allIds[0]).number),true);
assert.equal(nodes.find(n=>n.id===allIds[1]).ready,false);
assert.equal(workflow.levels.every((level,i)=>level.every(n=>n.depth===i)),true);
assert.throws(()=>projectWorkflowView(apply(clean,{type:'rename',title:'新版本'}),proposal),/当前项目版本/);
assert.deepEqual(projectWorkflowView(newProject(id(240),'空项目')).levels,[]);
assert.ok(!JSON.stringify(workflow).includes(mathRef.sha256));
const completedWorkflow=projectWorkflowView(largeProject);
assert.equal(completedWorkflow.direct,1);assert.equal(completedWorkflow.levels[0][0].receipt,'direct');
console.log('任务依赖分层视图：同版本候选、前序编号、就绪与直接回执、空项目及摘要最小化合同通过');

assert.equal(nodes.find(n=>n.id===allIds[1]).eligible,true);
assert.equal(nodes.find(n=>n.id===allIds[1]).ready,false);
const manualOnly=apply(newProject(id(241),'未接入模块'),{type:'add-task',task:{id:id(242),module:'assistant',title:'人工任务',inputs:[],dependsOn:[]}});
assert.equal(projectWorkflowView(manualOnly).levels[0][0].eligible,false);
assert.equal(projectWorkflowView(manualOnly).levels[0][0].ready,false);
console.log('工作流选择资格与执行就绪分别判定合同通过');

{
 const eligibleForPlanning=p=>JSON.parse(projectPlanningMessages(p,'规划')[1].content).tasks;
 for(const [module,bytes,eligible] of [['math',0,false],['math',1,true],['math',12000,true],['math',12001,false],['measurement',200000,true],['measurement',200001,false],['research',1100000,true],['research',1100001,false],['latex',1,false]]){
  let p=newProject(id(900),'资格边界');
  const f={sha256:hash(900),name:'input.json',bytes};
  p=apply(p,{type:'add-file',file:f});
  p=apply(p,{type:'add-task',task:{id:id(901),module,title:'任务',inputs:[f.sha256],dependsOn:[]}});
  const row=projectWorkflowView(p).levels[0][0];
  assert.equal(row.eligible,eligible);assert.equal(row.ready,eligible);
  assert.equal(eligibleForPlanning(p)[0].eligible,eligible);
  if(eligible)assert.equal(planProjectBatch(p,[id(901)]).length,1);
  else assert.throws(()=>planProjectBatch(p,[id(901)]));
 }
 let p=newProject(id(902),'依赖资格');
 const f={sha256:hash(902),name:'input.json',bytes:50};
 p=apply(p,{type:'add-file',file:f});
 p=apply(p,{type:'add-task',task:{id:id(903),module:'math',title:'上游',inputs:[f.sha256],dependsOn:[]}});
 p=apply(p,{type:'add-task',task:{id:id(904),module:'research',title:'下游',inputs:[f.sha256],dependsOn:[id(903)]}});
 assert.equal(projectWorkflowView(p).levels[1][0].eligible,true);
 assert.equal(projectWorkflowView(p).levels[1][0].ready,false);
 assert.equal(eligibleForPlanning(p)[1].eligible,true);
 assert.equal(planProjectBatch(p,[id(903),id(904)]).length,2);
 const stale=validateProject({...p,tasks:[p.tasks[0],{...p.tasks[1],handoff:{source:id(903),adapter:'math-samples-describe',sourceRecordSha256:hash(903)}}]});
 assert.equal(projectWorkflowView(stale).levels[1][0].eligible,false);
 assert.equal(eligibleForPlanning(stale)[1].eligible,false);
 assert.throws(()=>planProjectBatch(stale,[id(904)]));
}
console.log('工作台及AI规划资格：九个预算边界、等待依赖及过期交接一致性通过');

 // Transaction stub tests actual store control flow, not browser IndexedDB behavior.
 {
  let saved=structuredClone(q),writes=0;
  const db={transaction(name,mode){
   assert.equal(name,'projects');assert.equal(mode,'readwrite');
   let pending=0,aborted=false;
   const tx={abort(){aborted=true;queueMicrotask(()=>tx.onabort())},objectStore(){
    function request(value){const req={result:value};pending++;queueMicrotask(()=>{if(aborted)return;req.onsuccess();pending--;if(!pending&&!aborted)queueMicrotask(()=>{if(!aborted)tx.oncomplete()})});return req}
    return {get(key){assert.equal(key,saved.id);return request(structuredClone(saved))},put(value){writes++;saved=structuredClone(value);return request(value.id)}}
   }};
   return tx;
  }};
  const {commitProject}=await import('../cloudflare-rh/public/research-project-store.mjs');
  assert.deepEqual(await commitProject(db,q.id,q.revision,{type:'add-file',file:{...f,name:'同内容.csv'}}),q);
  assert.equal(writes,0);
  await assert.rejects(commitProject(db,q.id,0,{type:'add-file',file:f}),/版本/);
  await assert.rejects(commitProject(db,q.id,q.revision,{type:'add-file',file:{...f,bytes:9}}),/冲突/);
  assert.equal(writes,0);
  const updated=await commitProject(db,q.id,q.revision,{type:'rename',title:'新名称'});
  assert.equal(updated.revision,q.revision+1);assert.equal(writes,1);assert.deepEqual(saved,updated);
 }
