import {MODULES,MAX_MANIFEST,newProject,importAsNew,fileReference,taskRoute} from './research-project-core.mjs';
import {openProjects,listProjects,createProject,commitProject,deleteProject} from './research-project-store.mjs';
const $=id=>document.getElementById(id),make=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
const uid=()=>crypto.randomUUID().replaceAll('-','');
const status=t=>{$('status').textContent=t};
let db=null,rows=[],current=null,busy=false;
function option(label,value){const o=make('option',label);o.value=value;return o}
function choices(node,items){node.replaceChildren(...items.map(([name,value])=>option(name,value)))}
function button(text,fn){const b=make('button',text);b.type='button';b.addEventListener('click',()=>run(fn));return b}
function lock(value){busy=value;for(const n of document.querySelectorAll('button,input,select'))n.disabled=value||!db;for(const id of ['export','delete'])$(id).disabled=value||!db||!current}
function selected(node){return Array.from(node.selectedOptions,o=>o.value)}
function render(){
 choices($('projects'),rows.map(p=>[p.title+' · v'+p.revision,p.id]));
 if(current)$('projects').value=current.id;
 $('active').hidden=!current;
 if(!current){lock(busy);return}
 $('project-title').textContent=current.title;
 $('revision').textContent='本机版本 '+current.revision+' · '+current.files.length+' 份资料 · '+current.tasks.length+' 项计划';
 $('rename-title').value=current.title;
 choices($('inputs'),current.files.map(f=>[f.name+' · '+f.sha256.slice(0,12),f.sha256]));
 choices($('depends'),current.tasks.map(t=>[t.title,t.id]));
 $('files').replaceChildren();
 for(const f of current.files){const row=make('div');row.className='entry';row.append(make('strong',f.name),make('p',f.bytes+' 字节'),make('code',f.sha256),make('p'),button('移除引用',()=>mutate({type:'remove-file',sha256:f.sha256})));$('files').append(row)}
 $('tasks').replaceChildren();
 for(const t of current.tasks){
  const row=make('div');row.className='entry';const a=make('a','打开模块');a.href=taskRoute(t);a.target='_blank';a.rel='noopener';
  row.append(make('strong',t.title),make('p',MODULES[t.module].label+' · 计划（未核验执行）'),make('p','资料：'+(t.inputs.map(h=>current.files.find(f=>f.sha256===h).name).join('、')||'无')+'；依赖：'+(t.dependsOn.map(i=>current.tasks.find(x=>x.id===i).title).join('、')||'无')),a,make('p'),button('删除计划',()=>mutate({type:'remove-task',id:t.id})));$('tasks').append(row);
 }
 lock(busy);
}
async function refresh(preferred=current?.id){rows=await listProjects(db);rows.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN')||a.id.localeCompare(b.id));current=rows.find(p=>p.id===preferred)||rows[0]||null;render()}
async function run(fn){if(busy||!db)return;lock(true);try{await fn()}catch(e){status('操作未完成：'+(e?.message||String(e)))}finally{lock(false)}}
async function mutate(command){if(!current)throw Error('请先建立项目');const old=current;const p=await commitProject(db,old.id,old.revision,command);await refresh(p.id);status(p.revision===old.revision?'相同资料已登记，未重复添加。':'已保存本机项目版本 '+p.revision)}
for(const [id,m] of Object.entries(MODULES))$('module').append(option(m.label,id));
$('projects').addEventListener('change',()=>{current=rows.find(p=>p.id===$('projects').value)||null;render()});
$('refresh').onclick=()=>run(async()=>{await refresh();status('已重新读取本机项目。')});
$('create').onclick=()=>run(async()=>{const p=await createProject(db,newProject(uid(),$('new-title').value));$('new-title').value='';await refresh(p.id);status('已创建本机项目。')});
$('rename').onclick=()=>run(()=>mutate({type:'rename',title:$('rename-title').value.trim()}));
$('add-file').onclick=()=>run(async()=>{const f=$('source-file').files[0];if(!f)throw Error('请选择文件');const ref=await fileReference(f);await mutate({type:'add-file',file:ref});$('source-file').value=''});
$('add-task').onclick=()=>run(async()=>{await mutate({type:'add-task',task:{id:uid(),module:$('module').value,title:$('task-title').value.trim(),inputs:selected($('inputs')),dependsOn:selected($('depends'))}});$('task-title').value=''});
$('import').onclick=()=>run(async()=>{const f=$('import-file').files[0];if(!f||f.size>MAX_MANIFEST)throw Error('请选择不超过256 KiB的项目 JSON');const p=await createProject(db,importAsNew(await f.text(),uid()));$('import-file').value='';await refresh(p.id);status('已导入独立副本，不覆盖原项目。')});
$('export').onclick=()=>run(async()=>{const requested=current?.id;await refresh(requested);if(!requested||current?.id!==requested)throw Error('项目不存在，请重新选择');const url=URL.createObjectURL(new Blob([JSON.stringify(current)],{type:'application/json'})),a=make('a');a.href=url;a.download='rhmath-project-'+current.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);status('已请求导出清单；不包含原始文件。')});
$('delete').onclick=()=>run(async()=>{if(!current)return;if(!confirm('删除本机项目清单？不会删除原始文件。'))return;await deleteProject(db,current.id,current.revision);await refresh();status('已删除本机项目清单。')});
lock(true);
try{db=await openProjects();await refresh();status('本机存储已就绪；未进行云同步。')}catch(e){db=null;status('本机存储不可用：'+(e?.message||String(e)))}finally{lock(false)}
