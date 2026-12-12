import {createProject,appendProject,exportProject,importProject,PROJECT_PACKAGE_LIMIT} from '../public/gameanything-projects.mjs';
import {readStoredProjects,saveStoredProjects,PROJECT_DB_CHANNEL,PROJECT_BACKUP_LIMIT,exportProjectBackup,importProjectBackup,mergeProjectBackup} from '../public/gameanything-project-db.mjs';
export function mountGameProjects({getCurrent,canOperate,restore,download,read=readStoredProjects,write=saveStoredProjects,doc=document,makeChannel=()=>new BroadcastChannel(PROJECT_DB_CHANNEL),listen=(event,fn)=>addEventListener(event,fn),approve=message=>confirm(message),newId=()=>crypto.randomUUID(),now=()=>Date.now()}){
 const $=id=>doc.getElementById(id),list=$('gaProjectList'),versions=$('gaProjectVersion'),status=$('gaProjectStatus'),name=$('gaProjectName'),file=$('gaProjectImport');
 const ids=['gaProjectRefresh','gaProjectNew','gaProjectSave','gaProjectRestore','gaProjectExport','gaProjectDelete','gaProjectList','gaProjectVersion','gaProjectName','gaProjectImport','gaProjectBackup','gaProjectMerge'];
 let cache=[],snapshot=null,ready=false,busy=false,stale=false,epoch=0;
 let channel=null;try{channel=makeChannel()}catch{}
 const selected=()=>cache.find(p=>p.id===list.value);
 function options(el,items){el.replaceChildren();for(const [value,label] of items){const opt=doc.createElement('option');opt.value=value;opt.textContent=label;el.append(opt)}}
 function selectVersions(keep=''){const p=selected();options(versions,p?p.versions.map((v,i)=>[String(i),'版本 '+(i+1)+' · '+new Date(v.at).toLocaleString()]):[]);if(p)versions.value=keep!==''&&p.versions[Number(keep)]?keep:String(p.versions.length-1);update()}
 function render(id=list.value,keep=''){options(list,[['','选择已保存工程'],...cache.map(p=>[p.id,p.name+' · '+p.versions.length+' 个版本'])]);list.value=cache.some(p=>p.id===id)?id:'';selectVersions(keep)}
 function update(){const blocked=!canOperate()||busy;if(!canOperate())epoch++;ids.forEach(id=>$(id).disabled=blocked);const has=!!getCurrent(),p=selected(),unavailable=blocked||!ready||stale;
  $('gaProjectNew').disabled=unavailable||!has;$('gaProjectSave').disabled=unavailable||!has||!p;$('gaProjectRestore').disabled=$('gaProjectExport').disabled=$('gaProjectDelete').disabled=unavailable||!p;versions.disabled=unavailable||!p;file.disabled=unavailable;$('gaProjectBackup').disabled=unavailable;$('gaProjectMerge').disabled=unavailable;
 }
 function requireReady(){if(!ready||stale)throw Error('请先读取最新本机存档')}
 async function attempt(fn){if(!canOperate()||busy)return;busy=true;const ticket=++epoch;update();try{await fn(ticket)}catch(e){status.textContent='未完成：'+String(e.message||'存档错误').slice(0,200)}finally{busy=false;update()}}
 function guard(ticket){if(ticket!==epoch||!canOperate())throw Error('当前操作已变更，请重新操作')}
 async function refresh(ticket,id=list.value,keep=versions.value){
  try{const result=await read();guard(ticket);cache=result.projects;snapshot=result.raw;ready=true;stale=false;render(id,keep);status.textContent='已读取 '+cache.length+'/32 个本机工程。'}
  catch(e){stale=true;throw e}
 }
 async function persist(next,id,ticket){
  guard(ticket);requireReady();
  let result;
  try{result=await write(next,snapshot)}catch(e){stale=true;throw e}
  // IDB already committed. A later broadcast or UI epoch change must not
  // re-enable mutation against a potentially obsolete snapshot.
  try{channel?.postMessage('changed')}catch{}
  if(ticket!==epoch||!canOperate()||stale){
   stale=true;status.textContent='本次本机写入已提交，但操作期间状态发生变化；请重新读取存档后继续。';return false;
  }
  cache=result.projects;snapshot=result.raw;ready=true;stale=false;render(id);return true;
 }
 function freshSelected(){requireReady();const p=selected();if(!p)throw Error('请选择工程');return p}
 $('gaProjectRefresh').onclick=()=>attempt(ticket=>refresh(ticket));
 list.onchange=()=>selectVersions();
 $('gaProjectNew').onclick=()=>attempt(async ticket=>{requireReady();const a=getCurrent();if(!a)throw Error('尚无可保存游戏');const p=createProject(newId(),name.value||a.game.title,a.kind,a.game,now());if(!approve('将当前游戏保存到本浏览器？同一浏览器的其他使用者可能看到游戏内容。请勿保存私人资料。'))return;if(await persist([...cache,p],p.id,ticket))status.textContent='已新建本机工程；未上传或云同步。'});
 $('gaProjectSave').onclick=()=>attempt(async ticket=>{const a=getCurrent(),p=freshSelected();if(!a)throw Error('尚无可保存游戏');const next=appendProject(p,a.kind,a.game,now());if(!approve('向 '+p.name+' 追加当前游戏版本？'))return;if(await persist(cache.map(x=>x.id===p.id?next:x),p.id,ticket))status.textContent='已追加新版本，旧版本保留。'});
 $('gaProjectRestore').onclick=()=>attempt(async ticket=>{const p=freshSelected(),i=Number(versions.value),v=p.versions[i];if(!Number.isInteger(i)||!v)throw Error('请选择有效版本');const latest=await read();guard(ticket);if(latest.raw!==snapshot){stale=true;throw Error('存档已变更，请刷新')}if(!approve('载入 '+p.name+' 的版本 '+(i+1)+'？当前未保存游戏可能被替换。'))return;guard(ticket);restore(p.kind,v.game);status.textContent='已载入并重新验证该版本；未调用模型。'});
 $('gaProjectExport').onclick=()=>attempt(()=>{const p=freshSelected();download(exportProject(p),'ruoshui-game-project.json','application/json');status.textContent='已发起工程文件下载，包含所有存档版本。'});
 $('gaProjectDelete').onclick=()=>attempt(async ticket=>{const p=freshSelected();if(!approve('删除本机工程 '+p.name+' 及其全部版本？建议先导出备份。'))return;if(await persist(cache.filter(x=>x.id!==p.id),'',ticket))status.textContent='已删除本机存档，当前试玩不变。'});
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(!f)return;return attempt(async ticket=>{requireReady();if(!f.size||f.size>PROJECT_PACKAGE_LIMIT*3)throw Error('工程文件容量无效');const raw=await f.text();guard(ticket);const p=importProject(raw,newId());if(!approve('将 '+p.name+' 及其 '+p.versions.length+' 个版本另存为新的本机工程？不会上传，也不会覆盖原项目。'))return;if(await persist([...cache,p],p.id,ticket))status.textContent='已导入并验证所有版本。'})};
 $('gaProjectBackup').onclick=()=>attempt(async ticket=>{
  requireReady();const latest=await read();guard(ticket);
  if(latest.raw!==snapshot){stale=true;throw Error('存档已变更，请刷新')}
  download(exportProjectBackup(latest.projects),'ruoshui-game-projects-backup.json','application/json');
  status.textContent='已发起整库备份下载，包含全部工程及历史版本；未上传。';
 });
 const mergeFile=$('gaProjectMerge');
 mergeFile.onchange=()=>{const f=mergeFile.files?.[0];mergeFile.value='';if(!f)return;return attempt(async ticket=>{
  requireReady();if(!f.size||f.size>PROJECT_BACKUP_LIMIT*3)throw Error('工程整库备份容量无效');
  const raw=await f.text();guard(ticket);
  const incoming=importProjectBackup(raw),merged=mergeProjectBackup(cache,incoming),added=merged.length-cache.length;
  if(!added){status.textContent='备份中的工程已全部存在或为空，无需写入。';return}
  if(!approve('将 '+added+' 个新工程及全部历史版本合并至本机？不会覆盖或上传现有工程。'))return;
  if(await persist(merged,list.value,ticket))status.textContent='已合并 '+added+' 个新工程及全部历史版本，原有工程保留。';
 })};
 if(channel)channel.onmessage=()=>{stale=true;epoch++;status.textContent='其他标签页已修改工程，请重新读取。';update()};
 listen('pagehide',()=>{epoch++});update();return {update};
}
