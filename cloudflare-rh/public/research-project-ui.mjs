import {MODULES,MAX_MANIFEST,newProject,importAsNew,projectSourceOverview,projectReceiptImpact,fileReference,taskRoute,verifyMeasurementRecord,verifyComputeRecord,executionReadiness,executeProjectTask,planProjectBatch,projectBatchResources,expandProjectBatch,createProjectBatchProposal,readProjectBatchProposal,MAX_BATCH_PROPOSAL_BYTES,verifyProjectBatchInputs,executeProjectBatch,HANDOFF_ADAPTERS,prepareProjectHandoff,executeProjectHandoffPipeline,validateProjectBatchProposal,prepareProjectBatchResume,MAX_BATCH_RESUME_BYTES,prepareProjectPipelineResume,MAX_PIPELINE_RESUME_BYTES,extractProjectResult,collectProjectEvidence,verifyProjectResultBundle,prepareProjectPublicationReference,verifyProjectPublicationReference,prepareProjectPublicationReport,prepareProjectPublicationTex,prepareProjectPublicationOffice,auditProjectSources,prepareProjectSourceRegistration} from './research-project-core.mjs';
import {openProjects,listProjects,getProject,createProject,commitProject,deleteProject} from './research-project-store.mjs';
const $=id=>document.getElementById(id),make=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
const uid=()=>crypto.randomUUID().replaceAll('-','');
const status=t=>{$('status').textContent=t};
let db=null,rows=[],current=null,busy=false,replayAbort=null;
function option(label,value){const o=make('option',label);o.value=value;return o}
function choices(node,items){node.replaceChildren(...items.map(([name,value])=>option(name,value)))}
function button(text,fn){const b=make('button',text);b.type='button';b.addEventListener('click',()=>run(fn));return b}
function lock(value){busy=value;for(const n of document.querySelectorAll('button,input,select'))n.disabled=value||!db;for(const id of ['export','delete'])$(id).disabled=value||!db||!current;$('cancel-replay').disabled=!replayAbort}
function selected(node){return Array.from(node.selectedOptions,o=>o.value)}
// All exports retain their original bytes, names and MIME types; no network transfer.
function requestDownload(data,mime,name){
 const url=URL.createObjectURL(new Blob([data],{type:mime}));
 try{const a=make('a');a.href=url;a.download=name;a.click()}
 finally{setTimeout(()=>URL.revokeObjectURL(url),3000)}
}
function showBatchPlan(plan,select=false){
 const resources=projectBatchResources(current,plan.map(t=>t.id));
 const preview=plan.map((t,i)=>(i+1)+'. '+t.title+' — '+current.files.find(f=>f.sha256===t.input).name).join('\n')+'\n需选择 '+resources.inputs.length+' 份登记原件（去重后 '+resources.totalBytes+' 字节），仍须核验原件。';
 if(select){const chosen=new Set(plan.map(t=>t.id));for(const o of $('batch-tasks').options)o.selected=chosen.has(o.value);$('batch-files').value=''}
 $('batch-preview').textContent=preview;
}

function handoffFields(parent,module,label,columnsLabel){
 const adapter=make('select'),columns=make('input');
 adapter.setAttribute('aria-label',label);
 choices(adapter,Object.entries(HANDOFF_ADAPTERS).filter(([,spec])=>spec.module===module)
  .map(([key,spec])=>[spec.label,key]));
 const action=make('label','下游分析');action.append(adapter);parent.append(action);
 if(module==='research'){
  columns.type='text';columns.maxLength=1000;columns.setAttribute('aria-label',columnsLabel);
  const field=make('label','数值列名称（逗号分隔，须与表头一致；积分依次填写 x、y）');field.append(columns);parent.append(field);
 }
 return ()=>({adapter:adapter.value,columns:columns.value.split(',').map(v=>v.trim()).filter(Boolean)});
}
function render(){
 choices($('projects'),rows.map(p=>[p.title+' · v'+p.revision,p.id]));
 if(current)$('projects').value=current.id;
 $('active').hidden=!current;
 // Every render invalidates project-scoped file selections, including the last project being removed.
 for(const id of ['source-file','source-audit-files','batch-files','batch-proposal','batch-resume-file','pipeline-resume-file','result-bundle','evidence-files','publication-reference','publication-bundle-file'])$(id).value='';
 if(!current){lock(busy);return}
 $('project-title').textContent=current.title;
 $('revision').textContent='本机版本 '+current.revision+' · '+current.files.length+' 份资料 · '+current.tasks.length+' 项计划';
 $('rename-title').value=current.title;
 choices($('inputs'),current.files.map(f=>[f.name+' · '+f.sha256.slice(0,12),f.sha256]));
 choices($('depends'),current.tasks.map(t=>[t.title,t.id]));
 choices($('batch-tasks'),current.tasks.filter(t=>['math','research','measurement'].includes(t.module)&&t.inputs.length===1).map(t=>[MODULES[t.module].label+' · '+t.title,t.id]));
 $('batch-preview').textContent='请选择任务与登记原件。';
 choices($('evidence-tasks'),current.tasks.filter(t=>t.receipt?.kind.endsWith('-executed/1')).map(t=>[MODULES[t.module].label+' · '+t.title,t.id]));
 choices($('publication-tasks'),current.tasks.filter(t=>t.receipt?.kind.endsWith('-executed/1')).map(t=>[MODULES[t.module].label+' · '+t.title,t.id]));
 choices($('result-task'),current.tasks.filter(t=>t.receipt?.kind.endsWith('-executed/1')).map(t=>[MODULES[t.module].label+' · '+t.title,t.id]));
 $('source-audit-summary').textContent='';
 $('files').replaceChildren();
 const overview=projectSourceOverview(current);
 $('source-usage-summary').textContent='共 '+overview.files.length+' 份资料 · '+overview.totalBytes+' 字节；未被任务引用 '+overview.unusedCount+' 份 · '+overview.unusedBytes+' 字节。';
 choices($('unused-sources'),overview.files.filter(f=>!f.tasks.length).map(f=>[f.name+' · '+f.sha256.slice(0,12),f.sha256]));
 for(const f of overview.files){
  const row=make('div');row.className='entry';row.append(make('strong',f.name),make('p',f.bytes+' 字节'),make('code',f.sha256));
  if(f.tasks.length){row.append(make('p','被 '+f.tasks.length+' 项任务引用，不能移除：'+f.tasks.map(t=>t.title).join('、')))}
  else row.append(make('p','未被任务引用'),button('移除引用',()=>mutate({type:'remove-file',sha256:f.sha256})));
  $('files').append(row);
 }
 $('tasks').replaceChildren();
 for(const t of current.tasks){
  const row=make('div');row.className='entry';const a=make('a','打开模块');a.href=taskRoute(t);a.target='_blank';a.rel='noopener';
  row.append(make('strong',t.title),make('p',MODULES[t.module].label+(t.receipt?(t.receipt.kind.endsWith('-executed/1')?' · 本机执行已返回（非独立正确性认证）':' · 本机复算一致（非独立正确性认证）'):' · 计划（未核验执行）')),make('p','资料：'+(t.inputs.map(h=>current.files.find(f=>f.sha256===h).name).join('、')||'无')+'；依赖：'+(t.dependsOn.map(i=>current.tasks.find(x=>x.id===i).title).join('、')||'无')),a,make('p'),button('删除计划',()=>mutate({type:'remove-task',id:t.id})));if(t.receipt){row.append(make('p',t.receipt.boundInput?'已绑定登记原件':'无登记原件绑定；只验证记录内输入'),make('p','原记录 SHA-256'),make('code',t.receipt.recordSha256),make('p','计算结果 SHA-256'),make('code',t.receipt.resultSha256),make('p'),button('移除复算摘要',()=>mutate({type:'clear-receipt',id:t.id})))}
  if(!t.handoff){
   const edit=make('details'),name=make('input'),inputs=make('select'),deps=make('select');
   edit.append(make('summary','修改任务计划'));name.value=t.title;name.maxLength=120;name.setAttribute('aria-label','修改任务名称');
   inputs.multiple=true;inputs.size=4;inputs.setAttribute('aria-label','修改任务原始资料');
   choices(inputs,current.files.map(f=>[f.name+' · '+f.sha256.slice(0,12),f.sha256]));
   for(const o of inputs.options)o.selected=t.inputs.includes(o.value);
   deps.multiple=true;deps.size=4;deps.setAttribute('aria-label','修改任务前序依赖');
   choices(deps,current.tasks.slice(0,current.tasks.findIndex(x=>x.id===t.id)).map(x=>[x.title,x.id]));
   for(const o of deps.options)o.selected=t.dependsOn.includes(o.value);
   for(const [label,control] of [['任务名称',name],['原始资料（可多选）',inputs],['前序任务（可多选）',deps]]){const l=make('label',label);l.append(control);edit.append(l)}
   edit.append(make('p','修改资料或依赖将清除本任务及受影响的下游计算回执；仅改名保留回执。'),button('保存任务修改',async()=>{
    const preserveOrder=(before,after)=>before.filter(x=>after.includes(x)).concat(after.filter(x=>!before.includes(x)));
    const newInputs=preserveOrder(t.inputs,selected(inputs)),newDeps=preserveOrder(t.dependsOn,selected(deps));
    if(JSON.stringify(newInputs)!==JSON.stringify(t.inputs)||JSON.stringify(newDeps)!==JSON.stringify(t.dependsOn)){
     if(!confirm('修改输入或依赖将清除旧计算回执。'+('涉及 '+projectReceiptImpact(current,[t.id]).receiptIds.length+' 项旧回执。')+'是否继续？'))return;
    }
    await mutate({type:'edit-task',id:t.id,title:name.value.trim(),inputs:newInputs,dependsOn:newDeps});
   }));row.append(edit);
  }else row.append(make('p','成果交接计划由实际执行记录生成，不支持手动修改。'));
  if(['measurement','math','research'].includes(t.module)&&!t.dependsOn.length&&t.inputs.length<=1){
   const measurement=t.module==='measurement',name=measurement?'测量':t.module==='math'?'数学':'科研';
   const record=make('input');record.type='file';record.accept='.json,application/json';record.setAttribute('aria-label',name+'结果 JSON');
   const label=make('label',name+'工作台导出的单项结果 JSON');label.append(record);row.append(label);
   const source=make('input');source.type='file';source.accept='.json,application/json';source.setAttribute('aria-label','登记原始输入 JSON');
   if(t.inputs.length){const l=make('label','重新选择已登记的原始输入 JSON');l.append(source);row.append(l)}
   row.append(button('复算并登记摘要',async()=>{const snapshot=current;if(!snapshot||!record.files[0])throw Error('请选择计算结果记录');await ensureCurrentVersion(snapshot);const controller=new AbortController();replayAbort=controller;lock(true);status('正在本机复算…');
    try{const receipt=measurement?await verifyMeasurementRecord(snapshot,t.id,record.files[0],source.files[0]||null,{signal:controller.signal}):await verifyComputeRecord(snapshot,t.id,record.files[0],source.files[0]||null,{signal:controller.signal});if(controller.signal.aborted)throw Error('复算已取消');
     const next=await commitProject(db,snapshot.id,snapshot.revision,{type:measurement?'attach-measurement':'attach-computation',id:t.id,receipt});await refresh(next.id);status(name+'记录本机复算一致；已保存摘要，不代表独立正确性认证。')
    }finally{replayAbort=null;lock(busy)}}));
  }else if(['measurement','math','research'].includes(t.module))row.append(make('p','当前只支持无前序依赖、最多一份原始输入的单项计算记录复算。'));
  if(t.handoff)row.append(make('p','成果交接：'+HANDOFF_ADAPTERS[t.handoff.adapter].label),make('p','上游记录 SHA-256'),make('code',t.handoff.sourceRecordSha256));
  if(['measurement','math','research'].includes(t.module)){
   const gate=executionReadiness(current,t.id);row.append(make('p',gate.reason));
   if(gate.ready){
    const source=make('input');source.type='file';source.accept='.json,application/json';source.setAttribute('aria-label','执行输入 JSON');
    const l=make('label','选择已登记的原始任务 JSON');l.append(source);row.append(l);
    row.append(button('直接执行并导出',async()=>{
     const snapshot=current;if(!snapshot||!source.files[0])throw Error('请选择执行输入 JSON');
     if(!confirm('执行当前任务？仅使用已登记输入，本机运行；不会自动继承前序结果。'))return;
     await ensureCurrentVersion(snapshot);
     const controller=new AbortController();replayAbort=controller;lock(true);status('正在执行本机任务…');
     try{
      const {receipt,raw}=await executeProjectTask(snapshot,t.id,source.files[0],{signal:controller.signal});
      if(controller.signal.aborted)throw Error('执行已取消');
      const next=await commitProject(db,snapshot.id,snapshot.revision,{type:'attach-execution',id:t.id,receipt});
      await refresh(next.id);
      requestDownload(raw,'application/json','rhmath-'+t.module+'-result.json');
      status('本机执行已返回，已保存摘要并请求导出结果；上游更新会清除下游旧回执。请保存结果文件。');
     }finally{replayAbort=null;lock(busy)}
    }));
    if(['math','research'].includes(t.module)){
     const detail=make('details'),summary=make('summary','一键执行并交接科研分析');detail.append(summary,make('p','使用上方已登记的采样或数据清洗输入。自动生成并执行所选分析，失败即停。'));
     const readConfig=handoffFields(detail,t.module,'流水线下游分析','流水线数值列');
     detail.append(button('执行两段流水线并导出',async()=>{
      if(!source.files[0])throw Error('请先选择上方已登记执行输入 JSON');
      const snapshot=current,fields=readConfig(),spec=HANDOFF_ADAPTERS[fields.adapter];
      const config={...fields,taskId:uid(),title:t.title.slice(0,95)+' · '+spec.title};
      if(!confirm('执行两段流水线？'+spec.label+'。会新增下游任务并导出实际结果。仅在本机运行。'))return;
      await ensureCurrentVersion(snapshot);
      const controller=new AbortController();replayAbort=controller;lock(true);status('流水线原件预检…');
      try{
       const result=await executeProjectHandoffPipeline(snapshot,t.id,source.files[0],config,{signal:controller.signal,commit:(id,revision,command)=>commitProject(db,id,revision,command),onProgress:p=>status('流水线 '+p.stage+'：'+p.title)});
       await refresh(snapshot.id);
       if(result.records.length||result.derived){requestDownload(JSON.stringify(result),'application/json','rhmath-pipeline-result.json');}
       status('流水线已提交 '+result.records.length+'/2 项。'+(result.failure?'停止于 '+result.failure.stage+'：'+result.failure.reason:'两段均已返回。')+(result.records.length?' 已请求导出结果包。':''));
      }finally{replayAbort=null;lock(busy)}
     }));row.append(detail);
    }
   }
  }
  if(t.receipt?.kind.endsWith('-executed/1')&&['math','research'].includes(t.module)){
   const details=make('details'),summary=make('summary','生成下游科研任务');details.append(summary,make('p','根据当前任务的原始导出结果生成下游任务 JSON。'));
   const record=make('input');record.type='file';record.accept='.json,application/json';record.setAttribute('aria-label','交接源结果 JSON');const label=make('label','选择当前任务的原始结果记录');label.append(record);details.append(label);
   const readConfig=handoffFields(details,t.module,'交接下游分析','交接数值列');
   details.append(button('生成交接任务并导出输入',async()=>{
    if(!record.files[0])throw Error('请选择上游原始结果记录');
    const snapshot=current,fields=readConfig(),spec=HANDOFF_ADAPTERS[fields.adapter];
    if(!confirm('生成下游科研任务？'+spec.label+'。生成的输入文件需另行选择执行。'))return;
    await ensureCurrentVersion(snapshot);
    const controller=new AbortController();replayAbort=controller;lock(true);
    try{
     const {command,raw}=await prepareProjectHandoff(snapshot,t.id,record.files[0],{...fields,taskId:uid(),title:t.title.slice(0,95)+' · '+spec.title,signal:controller.signal});
     controller.signal.throwIfAborted();await ensureCurrentVersion(snapshot);controller.signal.throwIfAborted();
     const next=await commitProject(db,snapshot.id,snapshot.revision,command);await refresh(next.id);
     requestDownload(raw,'application/json',command.file.name);
     status('已原子登记下游任务及派生输入摘要，并请求导出输入 JSON；请保存后执行。');
    }finally{replayAbort=null;lock(busy)}
   }));row.append(details);
  }
  $('tasks').append(row);
 }
 lock(busy);
}
async function refresh(preferred=current?.id){rows=await listProjects(db);rows.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN')||a.id.localeCompare(b.id));current=rows.find(p=>p.id===preferred)||rows[0]||null;render()}
// Read the persisted version immediately before presenting a verified result or downloading.
async function refreshChecked(snapshot,result,message){
 await refresh(snapshot.id);
 if(current?.id!==snapshot.id||current.revision!==snapshot.revision||result.projectId!==snapshot.id||result.revision!==snapshot.revision)throw Error(message);
}
// Preserve selected files on a successful preflight; invalidate them only on stale state.
async function ensureCurrentVersion(snapshot,message='项目版本已变化，请重新选择任务与登记原件'){
 if(!snapshot)throw Error('请先建立项目');
 const latest=await getProject(db,snapshot.id);
 if(!latest||latest.revision!==snapshot.revision){
  await refresh(snapshot.id);
  throw Error(message);
 }
}
async function run(fn){if(busy||!db)return;lock(true);try{await fn()}catch(e){status('操作未完成：'+(e?.message||String(e)))}finally{lock(false)}}
function runCancellable(fn){return run(async()=>{
 const controller=new AbortController();replayAbort=controller;lock(true);
 const check=()=>{if(controller.signal.aborted)throw Error('本机项目操作已取消')};
 try{await fn(controller.signal,check)}finally{replayAbort=null;lock(busy)}
})}
async function mutate(command){
 const old=current,message='项目版本已变化，已刷新，请重新核对后操作';
 await ensureCurrentVersion(old,message);
 let p;
 try{p=await commitProject(db,old.id,old.revision,command)}
 catch(error){
  // The transactional CAS still guards edits made after the preflight.
  if(['项目版本已变化，请刷新后重试','项目不存在，请刷新'].includes(error?.message)){await refresh(old.id);throw Error(message)}
  throw error;
 }
 await refresh(p.id);
 status(p.revision===old.revision?'相同资料已登记，未重复添加。':'已保存本机项目版本 '+p.revision);
}
for(const [id,m] of Object.entries(MODULES))$('module').append(option(m.label,id));
$('projects').addEventListener('change',()=>{current=rows.find(p=>p.id===$('projects').value)||null;$('task-title').value='';render();status('已切换本机项目；请重新选择原始资料与任务。')});
$('cancel-replay').onclick=()=>{replayAbort?.abort();$('cancel-replay').disabled=true;status('已请求取消当前操作。')};
$('batch-import-plan').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('batch-proposal').files?.[0];if(!snapshot||!f||f.size>MAX_BATCH_PROPOSAL_BYTES)throw Error('请选择不超过16 KB的候选计划 JSON');
 const stalePlanMessage='项目版本已变化，请重新选择候选计划';
 await ensureCurrentVersion(snapshot,stalePlanMessage);check();
 const plan=await readProjectBatchProposal(snapshot,f,{signal});
 await ensureCurrentVersion(snapshot,stalePlanMessage);check();
 showBatchPlan(plan,true);$('batch-proposal').value='';
 status('已载入同版本候选计划；尚未执行，请核对计划并选择原件。');
});
$('batch-resume').onclick=()=>runCancellable(async(signal,check)=>{
 const f=$('batch-resume-file').files?.[0],snapshot=current;
 if(!f||f.size>MAX_BATCH_RESUME_BYTES)throw Error('请选择不超过34 MiB的部分批量结果包');
 const proposal=await prepareProjectBatchResume(snapshot,f,{signal});check();
 // 重新读取跨标签页可能更新的项目，不把旧版本的选择用于新版本。
 await ensureCurrentVersion(snapshot);check();
 const plan=validateProjectBatchProposal(current,proposal);
 showBatchPlan(plan,true);
 status('已核对原结果包及本机回执，仅选择 '+plan.length+' 项剩余任务；请重新选择所需原件并明确执行。');
});
$('pipeline-resume').onclick=()=>runCancellable(async(signal,check)=>{
 const f=$('pipeline-resume-file').files?.[0],snapshot=current;
 if(!f||f.size>MAX_PIPELINE_RESUME_BYTES)throw Error('请选择不超过16 MiB的部分流水线结果包');
 const recovered=await prepareProjectPipelineResume(snapshot,f,{signal});check();
 await ensureCurrentVersion(snapshot);check();
 const plan=validateProjectBatchProposal(current,recovered.proposal);
 showBatchPlan(plan,true);
 requestDownload(recovered.raw,'application/json',recovered.file.name);
 status('已核验流水线部分结果，仅选择未完成下游任务并请求导出派生原件；请保存、重新选择原件并明确执行。尚未重跑。');
});
$('source-audit-run').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,files=Array.from($('source-audit-files').files||[]);
 if(!snapshot||!files.length)throw Error('请选择需要核验的原始资料');
 await ensureCurrentVersion(snapshot);check();
 const report=await auditProjectSources(snapshot,files,{signal});check();
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验原件');check();
 const c=report.counts;
 $('source-audit-summary').textContent='已匹配 '+c.matched+' 份登记资料；本次未匹配 '+c.missing+' 份；未登记 '+c.unregistered+' 份；重复选择 '+c.duplicates+' 份；长度冲突 '+c.sizeConflicts+' 份。\n'+report.missing.map(f=>'未匹配：'+f.name).join('\n');
 if(confirm('下载原件核验报告 JSON？包含文件名称与摘要，请妥善保存。'))requestDownload(JSON.stringify(report,null,2),'application/json','rhmath-source-audit-'+report.projectId+'.json');
 status('原件核验完成；未执行任务、未写入项目或上传文件。');
});
$('evidence-export').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,ids=selected($('evidence-tasks')),files=Array.from($('evidence-files').files||[]);
 if(!snapshot||!ids.length||!files.length)throw Error('请选择任务及对应原始结果 JSON');
 if(!confirm('归档所选原始计算记录？文件包含原始输入与结果正文，请妥善保存，不会上传或重新计算。'))return;
 const bundle=await collectProjectEvidence(snapshot,ids,files,{signal});check();
 await refreshChecked(snapshot,bundle,'项目版本已变化，请重新核验原始记录');check();
 requestDownload(JSON.stringify(bundle),'application/json','rhmath-project-evidence-'+bundle.projectId+'.json');
 status('已核验并请求导出 '+bundle.records.length+' 项统一归档记录；未重新计算、未上传。');
});
$('result-verify-all').onclick=()=>runCancellable(async(signal,check)=>{
 const f=$('result-bundle').files?.[0],snapshot=current;
 if(!snapshot||!f||f.size>MAX_BATCH_RESUME_BYTES)throw Error('请选择不超过34 MiB的成果包');
 const report=await verifyProjectResultBundle(snapshot,f,{signal});check();
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验成果包');check();
 status('包内全部 '+report.records.length+' 项记录与当前本机回执一致；来源版本 '+report.bundleRevision+'，当前版本 '+report.revision+'，共 '+report.totalBytes+' 字节。'+(report.reportedFailure?'原成果包报告执行中止。':'')+' '+report.scope);
});
$('publication-verify').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,bundle=$('result-bundle').files?.[0],reference=$('publication-reference').files?.[0];
 if(!snapshot||!bundle||!reference)throw Error('请选择原始成果包及出版参考TXT');
 const result=await verifyProjectPublicationReference(snapshot,bundle,reference,{signal});check();
 await refreshChecked(snapshot,result,'项目版本已变化，请重新核验出版参考');check();
 status('出版参考 '+result.records+' 项结果与当前回执及原始成果包一致；参考版本 '+result.referenceRevision+'，当前版本 '+result.revision+'；TXT SHA-256：'+result.referenceSha256+'。'+result.scope+' 未重新计算、未上传。');
});
$('publication-bundle-verify').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,original=$('result-bundle').files?.[0],delivery=$('publication-bundle-file').files?.[0];
 if(!snapshot||!original||!delivery)throw Error('请选择原始成果包及科研统一出版ZIP');
 const {verifyResearchPublicationBundle}=await import('/static/latex/project-office.js');check();
 const result=await verifyResearchPublicationBundle(snapshot,original,delivery,{signal});check();
 await refreshChecked(snapshot,result,'项目版本已变化，请重新核验出版包');check();
 status('统一出版包 '+result.files+' 项文件反向核验通过；参考TXT摘要 '+result.referenceSha256+'。'+result.scope+' 未重新计算、未上传或调用模型。');
});
$('publication-bundle').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks'));
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm('一次核验并导出全部科研出版格式？包含完整计算结果及敏感资料的可能性，请妥善保存。PPTX仅来源索引，不含编译后的PDF；仅本机下载，不上传或调用模型。'))return;
 const reference=await prepareProjectPublicationReference(snapshot,f,ids,{signal});check();
 const {generateResearchPublicationBundle}=await import('/static/latex/project-office.js');check();
 const result=await generateResearchPublicationBundle(reference.raw,{signal});check();
 await refreshChecked(snapshot,reference,'项目版本已变化，请重新核验成果包');check();
 requestDownload(result.bytes,'application/zip','rhmath-publication-bundle-'+reference.projectId+'.zip');
 status('已核验整包并请求下载科研统一出版包；全部7项文件及摘要清单重读通过，参考TXT摘要 '+result.manifest.referenceSha256+'。未编译PDF、未验证客户端显示、未重新计算、未上传或调用模型。');
});
$('publication-office').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks')),target=$('publication-office-format').value;
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm(target==='pptx'?'生成仅含来源索引的 PowerPoint？不含计算结果正文，仅本机下载，不上传或调用模型。':'生成所选结果的本机 Office 报告？内容可能含敏感数据；仅下载，不上传或调用模型。'))return;
 const report=await prepareProjectPublicationOffice(snapshot,f,ids,target,{signal});check();
 const {generateLocalOffice}=await import('/static/latex/project-office.js');check();
 const result=generateLocalOffice(target,report.spec);
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验成果包');check();
 if(result.evidence?.roundTrip!==true)throw Error('Office 包重读未通过');
 const mime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}[target];
 requestDownload(result.bytes,mime,report.name);
 status('已核验整包并请求下载 '+target.toUpperCase()+(target==='pptx'?' 成果汇报索引（不含结果正文）；参考TXT摘要 ':' 科研报告；参考TXT摘要 ')+report.referenceSha256+'。OOXML结构及包重读通过，未验证客户端渲染、未重新计算、未上传或调用模型。');
});
$('publication-tex').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks'));
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm('生成所选结果的可编辑 LaTeX 报告？结果可能含原始数据或敏感内容。仅本机下载，不编译、不上传或调用模型。'))return;
 const report=await prepareProjectPublicationTex(snapshot,f,ids,{signal});check();
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验成果包');check();
 requestDownload(report.tex,'text/plain;charset=utf-8',report.name);
 status('已核验整包并请求下载 XeLaTeX 科研报告源码；参考TXT摘要 '+report.referenceSha256+'。未编译、未重新计算、未上传或调用模型。');
});
$('publication-tex-zip').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks'));
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm('导出科研 XeLaTeX 工程 ZIP？含完整报告结果及固定编译配置；仅本机下载，不自动上传、联网授权或编译。'))return;
 const report=await prepareProjectPublicationTex(snapshot,f,ids,{signal});check();
 const {generateResearchTexProject}=await import('/static/latex/project-office.js');check();
 const result=await generateResearchTexProject(report);check();
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验成果包');check();
 requestDownload(result.bytes,'application/zip',report.name.replace(/\.tex$/,'.zip'));
 status('已核验整包并请求下载科研 XeLaTeX 工程 ZIP；工程原件和配置重读通过，参考TXT摘要 '+result.referenceSha256+'。请手动导入高级工作台，另行确认资源授权。未编译、未重新计算、未上传或调用模型。');
});
$('publication-report').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks'));
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm('生成所选结果的静态科研报告？内容可能包含原始数据或敏感资料；仅本机下载，不上传或调用模型。'))return;
 const report=await prepareProjectPublicationReport(snapshot,f,ids,{signal});check();
 await refreshChecked(snapshot,report,'项目版本已变化，请重新核验成果包');check();
 requestDownload(report.html,'text/html;charset=utf-8',report.name);
 status('已核验整包并请求下载本机静态科研报告；参考TXT摘要 '+report.referenceSha256+'。未重新计算、未上传或调用模型；打开报告可使用浏览器打印为PDF。');
});
$('publication-export').onclick=()=>runCancellable(async(signal,check)=>{
 const snapshot=current,f=$('result-bundle').files?.[0],ids=selected($('publication-tasks'));
 if(!snapshot||!f||!ids.length)throw Error('请选择成果包及出版参考任务');
 if(!confirm('导出所选计算结果作为出版参考？结果可能包含原始数据、个人资料或敏感内容。仅本机下载，不调用模型；请检查后再自行上传。'))return;
 const result=await prepareProjectPublicationReference(snapshot,f,ids,{signal});check();
 await refreshChecked(snapshot,result,'项目版本已变化，请重新核验成果包');check();
 requestDownload(result.raw,'text/plain;charset=utf-8',result.name);
 status('已核验整包并请求导出所选出版参考 TXT；未重新计算、未上传或调用模型。检查内容后可在智能出版或AI组卷中手动选择。');
});
$('result-extract').onclick=()=>runCancellable(async(signal,check)=>{
 const f=$('result-bundle').files?.[0],taskId=$('result-task').value,snapshot=current;
 if(!snapshot||!f||f.size>MAX_BATCH_RESUME_BYTES||!taskId)throw Error('请选择当前任务和不超过34 MiB的成果包');
 const result=await extractProjectResult(snapshot,taskId,f,{signal});check();
 await refreshChecked(snapshot,result,'项目版本已变化，请重新核验成果包');check();
 requestDownload(result.raw,'application/json',result.name);
 status('所选单项原始记录已核验并请求导出；未核验其他记录、未重跑、未导入回执。');
});
$('batch-tasks').addEventListener('change',()=>{
 $('batch-preview').textContent='任务选择已变化，请重新检查批量顺序。';status('任务选择已变化，原件核验须重新执行。');
});
$('batch-files').addEventListener('change',()=>status('所选原件已变化，请重新核验。'));
$('batch-expand').onclick=()=>run(async()=>{
 const snapshot=current,ids=selected($('batch-tasks'));
 await ensureCurrentVersion(snapshot);
 const proposal=expandProjectBatch(snapshot,ids);
 const additions=proposal.plan.filter(t=>proposal.added.includes(t.id));
 projectBatchResources(snapshot,proposal.plan.map(t=>t.id));
 if(additions.length&&!confirm('补选 '+additions.length+' 项前序任务？\n'+additions.map(t=>t.title).join('\n')+'\n仅调整选择，不执行、不读取原件。'))return;
 await ensureCurrentVersion(snapshot);
 showBatchPlan(proposal.plan,true);
 status('前序依赖预检通过；仅调整任务选择，仍须选择原件并明确执行。');
});
$('batch-export-plan').onclick=()=>run(async()=>{
 const snapshot=current,ids=selected($('batch-tasks'));
 await ensureCurrentVersion(snapshot);
 const proposal=createProjectBatchProposal(snapshot,ids);
 await ensureCurrentVersion(snapshot);
 requestDownload(JSON.stringify(proposal,null,2),'application/json','rhmath-batch-plan-'+proposal.projectId+'.json');
 status('已请求导出 '+proposal.taskIds.length+' 项同版本批量计划；仅含项目、版本与任务编号，不包含原件或结果，未执行任务。');
});
$('batch-check').onclick=()=>run(async()=>{
 const snapshot=current,ids=selected($('batch-tasks'));
 await ensureCurrentVersion(snapshot);
 const plan=planProjectBatch(snapshot,ids);
 showBatchPlan(plan);
 status('批量顺序预检通过；仍须选择并验证原始文件。');
});
$('batch-verify-inputs').onclick=()=>run(async()=>{
 const snapshot=current,ids=selected($('batch-tasks')),files=Array.from($('batch-files').files||[]);
 await ensureCurrentVersion(snapshot);
 const controller=new AbortController();replayAbort=controller;lock(true);status('正在核验批量原件…');
 try{
  const result=await verifyProjectBatchInputs(snapshot,ids,files,{signal:controller.signal});
  controller.signal.throwIfAborted();
  await ensureCurrentVersion(snapshot);
  controller.signal.throwIfAborted();
  showBatchPlan(planProjectBatch(snapshot,ids));
  status('本次 '+result.inputs.length+' 份原件长度、摘要和结构核验通过；未执行计算，未写入项目。正式执行仍重新核验。');
 }finally{replayAbort=null;lock(busy)}
});
$('batch-run').onclick=()=>run(async()=>{
 const snapshot=current,ids=selected($('batch-tasks')),files=Array.from($('batch-files').files||[]);
 await ensureCurrentVersion(snapshot);
 const plan=planProjectBatch(snapshot,ids);
 if(!confirm('依次执行 '+plan.length+' 项本机任务？\n'+plan.map(t=>t.title).join('\n')+'\n失败即停；已提交结果保留，上游重跑会使下游旧回执失效。'))return;
 const controller=new AbortController();replayAbort=controller;lock(true);status('正在预检全部原件…');
 try{
  const result=await executeProjectBatch(snapshot,ids,files,{signal:controller.signal,commit:(id,revision,command)=>commitProject(db,id,revision,command),onProgress:p=>status('执行 '+(p.completed+1)+'/'+p.total+'：'+p.title)});
  await refresh(snapshot.id);
  if(result.records.length){
   requestDownload(JSON.stringify(result),'application/json','rhmath-batch-result.json');
  }
  status('批量已提交 '+result.records.length+'/'+result.planned.length+' 项。'+(result.failure?'停止：'+result.failure.reason:'所选任务均已返回。')+(result.records.length?' 已请求导出结果包，请保存。':''));
 }finally{replayAbort=null;lock(busy)}
});
$('refresh').onclick=()=>run(async()=>{await refresh();status('已重新读取本机项目。')});
$('create').onclick=()=>run(async()=>{const p=await createProject(db,newProject(uid(),$('new-title').value));$('new-title').value='';await refresh(p.id);status('已创建本机项目。')});
$('rename').onclick=()=>run(()=>mutate({type:'rename',title:$('rename-title').value.trim()}));
$('add-file').onclick=()=>run(async()=>{
 const snapshot=current,files=Array.from($('source-file').files||[]);
 if(!snapshot||!files.length)throw Error('请选择项目和文件');
 await ensureCurrentVersion(snapshot);
 const controller=new AbortController();replayAbort=controller;lock(true);status('正在核验待登记原件…');
 try{
  const result=await prepareProjectSourceRegistration(snapshot,files,{signal:controller.signal});
  controller.signal.throwIfAborted();await ensureCurrentVersion(snapshot);controller.signal.throwIfAborted();
  if(result.command){const saved=await commitProject(db,snapshot.id,snapshot.revision,result.command);await refresh(saved.id)}
  $('source-file').value='';
  status('登记 '+result.added+' 份资料，重复 '+result.duplicates+' 份；仅保存摘要，不保存原件正文。');
 }finally{replayAbort=null;lock(busy)}
});
$('remove-unused-sources').onclick=()=>run(async()=>{
 const ids=selected($('unused-sources'));if(!ids.length)throw Error('请选择未使用的资料引用');
 if(!confirm('移除 '+ids.length+' 份未被任务引用的资料？不会删除原件。'))return;
 await mutate({type:'remove-files',sha256s:ids});
});
$('add-task').onclick=()=>run(async()=>{await mutate({type:'add-task',task:{id:uid(),module:$('module').value,title:$('task-title').value.trim(),inputs:selected($('inputs')),dependsOn:selected($('depends'))}});$('task-title').value=''});
$('import').onclick=()=>run(async()=>{const f=$('import-file').files[0];if(!f||f.size>MAX_MANIFEST)throw Error('请选择不超过256 KiB的项目 JSON');const p=await createProject(db,importAsNew(await f.text(),uid()));$('import-file').value='';await refresh(p.id);status('已导入独立副本，不覆盖原项目；历史复算摘要须重新核验。')});
$('export').onclick=()=>run(async()=>{const requested=current?.id;await refresh(requested);if(!requested||current?.id!==requested)throw Error('项目不存在，请重新选择');requestDownload(JSON.stringify(current),'application/json','rhmath-project-'+current.id+'.json');status('已请求导出清单；不包含原始文件。')});
async function deleteCurrentProject(){
 const snapshot=current;
 if(!snapshot)return;
 const message='项目版本已变化，已刷新，请重新核对后删除';
 await ensureCurrentVersion(snapshot,message);
 if(!confirm('删除本机项目清单？不会删除原始文件。'))return;
 try{await deleteProject(db,snapshot.id,snapshot.revision)}
 catch(error){
  if(error?.message==='项目已变化，请刷新'){await refresh(snapshot.id);throw Error(message)}
  throw error;
 }
 await refresh();status('已删除本机项目清单。');
}
$('delete').onclick=()=>run(deleteCurrentProject);
lock(true);
try{db=await openProjects();await refresh();status('本机存储已就绪；未进行云同步。')}catch(e){db=null;status('本机存储不可用：'+(e?.message||String(e)))}finally{lock(false)}
