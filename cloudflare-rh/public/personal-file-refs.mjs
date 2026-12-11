// Reuse the existing project schema and IndexedDB store; no second database or uploads.
import {fileReference,auditProjectSources} from './research-project-core.mjs';
import {openProjects,listProjects,getProject,commitProject} from './research-project-store.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
export function initPersonalFileRefs(){
 let db=null,project=null,busy=false,loaded=false;
 const status=t=>{$('fileRefStatus').textContent=t};
 function lock(){
  $('fileRefLoad').disabled=busy;
  for(const id of ['fileRefProject','fileRefSearch'])$(id).disabled=busy||!loaded;
  for(const id of ['fileRefInput','fileRefRegister','fileRefOriginals','fileRefVerify'])$(id).disabled=busy||!project;
 }
 function clearSelections(){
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
  project=$('fileRefProject').value?await getProject(db,$('fileRefProject').value):null;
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
 lock();
}
