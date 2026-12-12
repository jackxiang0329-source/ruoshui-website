// Reuse the existing project schema and IndexedDB store; no second database or uploads.
import {fileReference,auditProjectSources,projectPlanningMessages,parseProjectPlanningReply,validateProjectBatchProposal,executeProjectBatch,prepareProjectBatchResume,projectWorkflowView,MAX_BATCH_TASKS} from './research-project-core.mjs';
import {openProjects,listProjects,getProject,commitProject} from './research-project-store.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
export function initPersonalFileRefs(){
 let db=null,project=null,busy=false,loaded=false,proposal=null,controller=null,resultBundle=null;
 let workflowDraft=[],shownProject,shownProposal,shownDraft;
 const status=t=>{$('fileRefStatus').textContent=t};
 function renderWorkflow(){
  if(project===shownProject&&proposal===shownProposal&&workflowDraft===shownDraft)return;
  shownProject=project;shownProposal=proposal;shownDraft=workflowDraft;
  const root=$('workflowLevels'),summary=$('workflowSummary');
  const focused=root.contains(document.activeElement)?document.activeElement.dataset.workflowChoice:null;
  root.replaceChildren();
  if(!project){summary.textContent='请选择本机项目。';return}
  let view;
  try{view=projectWorkflowView(project,proposal)}catch{summary.textContent='依赖视图不可用，请重新读取项目。';return}
  summary.textContent='项目版本 '+view.revision+' · '+view.total+' 项任务 · '+view.selected+' 项候选 · '+view.direct+' 项直接执行回执（仅当前快照）';
  const draft=new Set(proposal?proposal.taskIds:workflowDraft);
  for(const [i,level] of view.levels.entries()){
   const group=node('section');group.className='workflow-level';
   group.append(node('h4','依赖层 '+(i+1)));
   const list=node('ol');list.className='workflow-nodes';
   for(const item of level){
    const card=node('li');card.className='workflow-node';card.dataset.task=item.id;card.dataset.selected=String(item.selected);card.dataset.receipt=item.receipt;
    card.append(node('strong','#'+item.number+' '+item.title),node('p',item.module+' · '+(item.selected?'已选候选':'未选候选')),node('p',item.dependsOn.length?'前序：'+item.dependsOn.map(n=>'#'+n).join('、'):'无前序任务'),node('p',item.receipt==='direct'?'已有直接执行回执':item.receipt==='verified-record'?'已有复核记录（非直接执行回执）':'尚无回执'),node('p',item.reason));
    const label=node('label');label.className='workflow-choice';
    const choice=node('input');choice.type='checkbox';choice.dataset.workflowChoice=item.id;choice.checked=draft.has(item.id);
    choice.dataset.eligible=String(item.eligible);choice.disabled=busy||!item.eligible;
    label.append(choice,node('span',item.eligible?'选择任务 #'+item.number:'任务 #'+item.number+' 不支持批量执行'));
    card.dataset.draft=String(draft.has(item.id)&&!item.selected);
    card.append(label);list.append(card);
   }
   group.append(list);root.append(group);
  }
  if(focused)root.querySelector('[data-workflow-choice="'+focused+'"]')?.focus();
 }
 function lock(){
  $('fileRefLoad').disabled=busy;
  for(const id of ['fileRefProject','fileRefSearch'])$(id).disabled=busy||!loaded;
  for(const id of ['fileRefInput','fileRefRegister','fileRefOriginals','fileRefVerify','planGoal','planReply','planPrepare','planValidate','planImportFile','planImport'])$(id).disabled=busy||!project;
  $('planExport').disabled=busy||!project||!proposal;
  $('planRun').disabled=busy||!project||!proposal;
  $('planRunFiles').disabled=busy||!project||!proposal;
  $('planCancel').disabled=!controller;
  $('planResultExport').disabled=busy||!resultBundle;
  $('planResultDiscard').disabled=busy||!resultBundle;
  $('planResultInfo').textContent=resultBundle?'内存历史结果：项目 '+resultBundle.projectId+' · v'+resultBundle.revision+' · '+resultBundle.records.length+' 项；请下载保存。':'当前页面无待保存结果包。';
  $('planResumeFile').disabled=busy||!project;
  $('planResume').disabled=busy||!project;
  renderWorkflow();
  for(const choice of $('workflowLevels').querySelectorAll('[data-workflow-choice]'))choice.disabled=busy||choice.dataset.eligible!=='true';
  $('workflowValidate').disabled=busy||!project||!!proposal||workflowDraft.length===0;
  $('workflowClear').disabled=busy||!project||(!proposal&&workflowDraft.length===0);
  $('workflowDraftStatus').textContent=proposal?'已核验 '+proposal.taskIds.length+' 项候选。':workflowDraft.length?'待核验选择 '+workflowDraft.length+'/'+MAX_BATCH_TASKS+' 项；尚不可执行。':'尚无手动选择。';
 }
 function clearPlan(){proposal=null;workflowDraft=[];$('planImportFile').value='';$('planRunFiles').value='';$('planResumeFile').value='';$('planRunStatus').textContent='';$('planMessages').value='';$('planReply').value='';$('planGoal').value='';$('planPreview').textContent='';$('planStatus').textContent='';}
 function clearSelections(){
  clearPlan();
  $('fileRefInput').value='';$('fileRefOriginals').value='';$('fileRefAudit').textContent='';
 }
 function render(){
  const query=$('fileRefSearch').value.slice(0,160).normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
  const entries=project?.files.filter(f=>[f.name,f.sha256].join(' ').normalize('NFKC').toLocaleLowerCase('zh-CN').includes(query))||[];
  $('fileRefSummary').textContent=project?'当前项目版本 '+project.revision+' · '+project.files.length+' 份引用 · '+entries.length+' 份匹配':'请选择本机项目。';
  $('fileRefList').replaceChildren(...entries.map(f=>{
   const item=node('article');item.className='tile';
   item.append(node('h3',f.name),node('p',f.bytes.toLocaleString('zh-CN')+' 字节'),node('code',f.sha256));return item;
  }));
  lock();
 }
 async function run(fn){
  if(busy)return;busy=true;lock();
  try{await fn()}catch{status('本机操作未完成。请重新加载项目；检查权限、文件大小及项目版本。');project=null;clearSelections();render()}
  finally{busy=false;lock()}
 }
 async function refresh(preferred){
  const rows=await listProjects(db),select=$('fileRefProject');
  select.replaceChildren(node('option','请选择项目'));
  select.options[0].value='';
  for(const p of rows){const opt=node('option',p.title+' · v'+p.revision);opt.value=p.id;select.append(opt)}
  select.value=rows.some(p=>p.id===preferred)?preferred:'';
  project=select.value?await getProject(db,select.value):null;
  loaded=true;clearSelections();render();
 }
 $('fileRefLoad').addEventListener('click',()=>run(async()=>{
  if(!db)db=await openProjects();
  await refresh(project?.id||'');
  status('本机项目列表已读取。未读取原件正文或上传资料。');
 }));
 $('fileRefProject').addEventListener('change',()=>run(async()=>{
  const nextId=$('fileRefProject').value;
  if(resultBundle&&nextId!==project?.id){
   if(!confirm('切换项目将清除当前页面的历史结果包。请先下载保存，是否继续？')){$('fileRefProject').value=project?.id||'';return}
   resultBundle=null;
  }
  project=nextId?await getProject(db,nextId):null;
  clearSelections();render();status(project?'已读取所选项目的文件引用。':'尚未选择项目。');
 }));
 $('fileRefSearch').addEventListener('input',render);
 $('fileRefRegister').addEventListener('click',()=>run(async()=>{
  if(!project)return;
  const file=$('fileRefInput').files[0];if(!file){status('请先选择一份原件。');return}
  const before=project,ref=await fileReference(file);
  const next=await commitProject(db,before.id,before.revision,{type:'add-file',file:ref});
  await refresh(before.id);
  status(next.revision===before.revision?'该内容已登记，未新增重复引用。':'已登记文件名称、长度及 SHA-256；未保存文件正文。');
 }));
 $('fileRefVerify').addEventListener('click',()=>run(async()=>{
  if(!project)return;
  const files=Array.from($('fileRefOriginals').files||[]);
  if(!files.length){status('请重新选择需要核验的原件。');return}
  const snapshot=project,report=await auditProjectSources(snapshot,files);
  const current=await getProject(db,snapshot.id);
  if(!current||current.revision!==snapshot.revision){await refresh(snapshot.id);status('项目在核验期间发生变化，旧报告未展示，请重新选择原件。');return}
  $('fileRefOriginals').value='';
  const c=report.counts;
  $('fileRefAudit').textContent='项目版本 '+report.revision+'：匹配 '+c.matched+'；未匹配 '+c.missing+'；未登记 '+c.unregistered+'；重复 '+c.duplicates+'；长度冲突 '+c.sizeConflicts+'。\n'+report.rows.map(f=>f.name+' — '+({matched:'匹配',unregistered:'未登记','size-conflict':'长度冲突'}[f.status])).join('\n')+'\n未选择的登记资料列为未匹配；仅核对字节摘要，不认证来源。';
  status('本机原件核验完成，未修改项目。');
 }));

 async function freshProject(){
  if(!project)throw Error('no project');
  const latest=await getProject(db,project.id);
  if(!latest||latest.revision!==project.revision||JSON.stringify(latest)!==JSON.stringify(project)){await refresh(project.id);throw Error('stale project')}
  return latest;
 }
 $('planPrepare').addEventListener('click',()=>run(async()=>{
  const p=await freshProject();
  proposal=null;workflowDraft=[];$('planRunFiles').value='';$('planPreview').textContent='';$('planReply').value='';
  try{
   $('planMessages').value=JSON.stringify(projectPlanningMessages(p,$('planGoal').value),null,2);
   $('planStatus').textContent='已生成本机规划请求。可能含任务标题；如需使用模型，请先自行审阅，不会自动发送。';
  }catch{$('planMessages').value='';$('planStatus').textContent='请输入有效的规划目标（最多8 KB）。'}
 }));
 $('planValidate').addEventListener('click',()=>run(async()=>{
  const p=await freshProject();proposal=null;$('planRunFiles').value='';$('planPreview').textContent='';
  try{
   proposal=parseProjectPlanningReply(p,$('planReply').value);
   const ordered=validateProjectBatchProposal(p,proposal);
   $('planPreview').textContent=ordered.map((t,i)=>(i+1)+'. '+p.tasks.find(x=>x.id===t.id).title).join('\n');
   $('planStatus').textContent='已核验当前项目候选执行顺序；未执行任何任务。';
  }catch{proposal=null;$('planStatus').textContent='候选计划不符合当前项目的任务、依赖或格式要求。'}
 }));
 for(const id of ['planGoal','planReply'])$(id).addEventListener('input',()=>{
  proposal=null;workflowDraft=[];$('planRunFiles').value='';$('planPreview').textContent='';if(id==='planGoal')$('planMessages').value='';
  $('planStatus').textContent='内容已修改，请重新核验。';lock();
 });
 function setWorkflowDraft(ids){
  proposal=null;workflowDraft=ids;$('planRunFiles').value='';$('planImportFile').value='';$('planResumeFile').value='';
  $('planReply').value=ids.length?JSON.stringify({taskIds:ids}):'';$('planPreview').textContent='';$('planRunStatus').textContent='';
  $('planStatus').textContent=ids.length?'手动选择已变化，请先核验依赖与项目版本。':'已清空候选选择；未修改项目。';lock();
 }
 $('workflowLevels').addEventListener('change',e=>{
  const choice=e.target,id=choice.dataset.workflowChoice;
  if(!id||busy||!project||choice.dataset.eligible!=='true')return;
  const chosen=new Set(proposal?proposal.taskIds:workflowDraft);
  if(choice.checked)chosen.add(id);else chosen.delete(id);
  if(chosen.size>MAX_BATCH_TASKS){choice.checked=false;$('planStatus').textContent='每批最多 '+MAX_BATCH_TASKS+' 项；原选择未改变。';return}
  setWorkflowDraft(project.tasks.filter(t=>chosen.has(t.id)).map(t=>t.id));
 });
 $('workflowValidate').addEventListener('click',()=>{if(!busy&&!proposal&&workflowDraft.length)$('planValidate').click()});
 $('workflowClear').addEventListener('click',()=>{if(!busy&&project)setWorkflowDraft([])});
 $('planImportFile').addEventListener('change',()=>{
  proposal=null;workflowDraft=[];$('planRunFiles').value='';$('planReply').value='';$('planPreview').textContent='';$('planRunStatus').textContent='';
  $('planStatus').textContent='候选文件已变化，请明确导入并核验。';lock();
 });
 $('planImport').addEventListener('click',()=>run(async()=>{
  $('planStatus').textContent='正在核验候选计划…';
  const file=$('planImportFile').files[0];
  proposal=null;workflowDraft=[];$('planPreview').textContent='';$('planRunFiles').value='';$('planReply').value='';
  try{
   const p=await freshProject();
   if(!file||file.size<1||file.size>16000)throw Error('invalid plan file');
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
   const candidate=JSON.parse(raw);
   const latest=await freshProject();
   const ordered=validateProjectBatchProposal(latest,candidate);
   proposal={schema:'rhmath-project-batch-plan/1',projectId:p.id,revision:p.revision,taskIds:ordered.map(t=>t.id)};
   $('planReply').value=JSON.stringify({taskIds:proposal.taskIds});
   $('planPreview').textContent=ordered.map((t,i)=>(i+1)+'. '+t.title).join('\n');
   $('planStatus').textContent='已导入并核验同版本候选计划；未执行任何任务。请重新选择登记原件并明确确认。';
  }catch{proposal=null;$('planStatus').textContent='计划导入失败：请检查格式、依赖和当前项目版本。'}
  finally{$('planImportFile').value=''}
 }));
 $('planExport').addEventListener('click',()=>run(async()=>{
  if(!proposal)return;
  const p=await freshProject();validateProjectBatchProposal(p,proposal);
  const url=URL.createObjectURL(new Blob([JSON.stringify(proposal,null,2)],{type:'application/json'}));
  try{const a=node('a');a.href=url;a.download='rhmath-project-batch-plan.json';a.click()}
  finally{setTimeout(()=>URL.revokeObjectURL(url),3000)}
  $('planStatus').textContent='候选计划已导出；请到项目中心选择原件并明确执行。';
 }));

 // The existing engine validates every original before any execution and commits
 // each receipt using the existing revision-checked IndexedDB transaction.
 const runStatus=t=>{$('planRunStatus').textContent=t};
 $('planRun').addEventListener('click',()=>run(async()=>{
  if(!proposal)return;
  const snapshot=await freshProject(),ids=[...proposal.taskIds];
  const ordered=validateProjectBatchProposal(snapshot,proposal);
  const files=Array.from($('planRunFiles').files||[]);
  if(!files.length){runStatus('请重新选择本批任务的登记原件。');return}
  if(resultBundle&&!confirm('当前页面尚有上一批结果包。开始新任务将清除内存中的旧结果包，请先下载保存。是否继续？'))return;
  if(!confirm('明确执行 '+ordered.length+' 项本机任务？失败即停，已提交回执保留。上游重跑可能使下游旧回执失效。不会发送模型请求或上传原件。'))return;
  controller=new AbortController();resultBundle=null;lock();runStatus('正在核验全部原件…');
  try{
   const result=await executeProjectBatch(snapshot,ids,files,{
    signal:controller.signal,
    commit:(id,revision,command)=>commitProject(db,id,revision,command),
    onProgress:p=>runStatus('正在执行 '+(p.completed+1)+'/'+p.total+' 项：'+p.title)
   });
   resultBundle=result.records.length?result:null;
   try{await refresh(snapshot.id)}catch{project=null;clearSelections();render();runStatus('计算已返回 '+result.records.length+'/'+result.planned.length+' 项，但项目刷新失败。'+(resultBundle?'请先下载结果包，再重新加载项目。':'未生成结果包。'));return}
   runStatus('已提交 '+result.records.length+'/'+result.planned.length+' 项。'+(result.failure?'停止：'+result.failure.reason:'所选任务均已返回。')+(resultBundle?' 请明确下载结果包（可能含原始数据）。':' 未生成结果包。'));
  }catch{
   await refresh(snapshot.id);runStatus('执行未完成：请核对原件、格式、项目版本或取消状态；未获得结果包。');
  }finally{controller=null;lock()}
 }));
 $('planCancel').addEventListener('click',()=>{controller?.abort();runStatus('已请求取消；正在结束当前执行，已提交回执不会撤销。')});
 $('planResultExport').addEventListener('click',()=>{
  if(busy||!resultBundle)return;
  if(!confirm('下载本机结果包？其中可能含原始输入和计算结果，请妥善保存。'))return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(resultBundle)],{type:'application/json'}));
  try{const a=node('a');a.href=url;a.download='rhmath-batch-result.json';a.click()}
  finally{setTimeout(()=>URL.revokeObjectURL(url),3000)}
  runStatus('已请求下载结果包；不代表已保存到磁盘。');
 });
 $('planResultDiscard').addEventListener('click',()=>{
  if(busy||!resultBundle)return;
  if(!confirm('清除当前页面内存中的结果包？已提交的项目回执不会删除。'))return;
  resultBundle=null;runStatus('已清除内存结果包；本机项目回执未修改。');lock();
 });
 $('planResume').addEventListener('click',()=>run(async()=>{
  const snapshot=await freshProject(),file=$('planResumeFile').files[0];
  proposal=null;workflowDraft=[];$('planPreview').textContent='';$('planRunFiles').value='';
  if(!file){runStatus('请选择部分结果包。');return}
  try{
   const next=await prepareProjectBatchResume(snapshot,file);
   const latest=await freshProject();
   const ordered=validateProjectBatchProposal(latest,next);
   proposal=next;$('planReply').value=JSON.stringify({taskIds:next.taskIds});
   $('planPreview').textContent=ordered.map((t,i)=>(i+1)+'. '+t.title).join('\n');
   runStatus('剩余任务已核验；请重新选择原件并明确执行，未导入回执或自动重跑。');
  }catch{proposal=null;runStatus('部分结果包未通过当前项目版本及原始记录核验。')}
  finally{$('planResumeFile').value=''}
 }));
 lock();
}
