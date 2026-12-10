import {readProjects,writeProjects,createProject,appendProject,exportProject,importProject,STORE_LIMIT} from '../public/gameanything-projects.mjs';
export function mountGameProjects({getCurrent,canOperate,restore,download,storage=()=>localStorage,approve=message=>confirm(message),newId=()=>crypto.randomUUID(),now=()=>Date.now()}){
 const $=id=>document.getElementById(id),list=$('gaProjectList'),versions=$('gaProjectVersion'),status=$('gaProjectStatus'),name=$('gaProjectName'),file=$('gaProjectImport');
 const ids=['gaProjectRefresh','gaProjectNew','gaProjectSave','gaProjectRestore','gaProjectExport','gaProjectDelete','gaProjectList','gaProjectVersion','gaProjectName','gaProjectImport'];
 let cache=[],epoch=0,reading=false;
 const selected=()=>cache.find(p=>p.id===list.value);
 function options(el,items){el.replaceChildren();for(const [value,label] of items){const opt=document.createElement('option');opt.value=value;opt.textContent=label;el.append(opt)}}
 function selectVersions(){const p=selected();options(versions,p?p.versions.map((v,i)=>[String(i),'版本 '+(i+1)+' · '+new Date(v.at).toLocaleString()]):[]);if(p)versions.value=String(p.versions.length-1);update()}
 function refresh(id=list.value){cache=readProjects(storage());options(list,[['','选择已保存工程'],...cache.map(p=>[p.id,p.name+' · '+p.versions.length+' 个版本'])]);list.value=cache.some(p=>p.id===id)?id:'';selectVersions()}
 function update(){const blocked=!canOperate()||reading;if(!canOperate())epoch++;ids.forEach(id=>$(id).disabled=blocked);const has=!!getCurrent(),p=selected();
  $('gaProjectNew').disabled=blocked||!has;$('gaProjectSave').disabled=blocked||!has||!p;$('gaProjectRestore').disabled=$('gaProjectExport').disabled=$('gaProjectDelete').disabled=blocked||!p;versions.disabled=blocked||!p;
 }
 function attempt(fn){if(!canOperate()||reading)return;try{fn()}catch(e){status.textContent='未完成：'+String(e.message||'存档错误').slice(0,200)}finally{update()}}
 function fresh(){const p=readProjects(storage()).find(x=>x.id===list.value);if(!p)throw Error('工程不存在，请刷新存档');if(JSON.stringify(p)!==JSON.stringify(selected()))throw Error('工程已在其他操作中变更，请刷新存档');return p}
 $('gaProjectRefresh').onclick=()=>attempt(()=>{refresh();status.textContent='已读取 '+cache.length+' 个本机工程。'});
 list.onchange=selectVersions;
 $('gaProjectNew').onclick=()=>attempt(()=>{const a=getCurrent();if(!a)throw Error('尚无可保存游戏');const p=createProject(newId(),name.value||a.game.title,a.kind,a.game,now());if(!approve('将当前游戏保存到本浏览器？同一浏览器的其他使用者可能看到游戏内容。请勿保存私人资料。'))return;const next=[...readProjects(storage()),p];writeProjects(storage(),next);refresh(p.id);status.textContent='已新建本机工程；未上传或云同步。'});
 $('gaProjectSave').onclick=()=>attempt(()=>{const a=getCurrent(),p=fresh();if(!a)throw Error('尚无可保存游戏');const next=appendProject(p,a.kind,a.game,now());if(!approve('向 '+p.name+' 追加当前游戏版本？'))return;const all=readProjects(storage());if(JSON.stringify(all.find(x=>x.id===p.id))!==JSON.stringify(p))throw Error('工程已变更，请刷新');writeProjects(storage(),all.map(x=>x.id===p.id?next:x));refresh(p.id);status.textContent='已追加新版本，旧版本保留。'});
 $('gaProjectRestore').onclick=()=>attempt(()=>{const p=fresh(),i=Number(versions.value),v=p.versions[i];if(!Number.isInteger(i)||!v)throw Error('请选择有效版本');if(!approve('载入 '+p.name+' 的版本 '+(i+1)+'？当前未保存游戏可能被替换。'))return;restore(p.kind,v.game);status.textContent='已载入并重新验证该版本；未调用模型。'});
 $('gaProjectExport').onclick=()=>attempt(()=>{const p=fresh();download(exportProject(p),'ruoshui-game-project.json','application/json');status.textContent='已发起工程文件下载，包含所有存档版本。'});
 $('gaProjectDelete').onclick=()=>attempt(()=>{const p=fresh();if(!approve('删除本机工程 '+p.name+' 及其全部版本？建议先导出备份。'))return;const all=readProjects(storage());if(JSON.stringify(all.find(x=>x.id===p.id))!==JSON.stringify(p))throw Error('工程已变更，请刷新');writeProjects(storage(),all.filter(x=>x.id!==p.id));refresh('');status.textContent='已删除本机存档，当前试玩不变。'});
 file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f||!canOperate()||reading)return;reading=true;const ticket=++epoch;update();try{if(!f.size||f.size>STORE_LIMIT*3)throw Error('工程文件容量无效');const raw=await f.text();if(ticket!==epoch||!canOperate())throw Error('当前操作已变更，请重新导入');const p=importProject(raw,newId());if(!approve('将 '+p.name+' 及其 '+p.versions.length+' 个版本另存为新的本机工程？不会上传，也不会覆盖原项目。'))return;writeProjects(storage(),[...readProjects(storage()),p]);refresh(p.id);status.textContent='已导入并验证所有版本。'}catch(e){status.textContent='导入失败：'+String(e.message||'错误').slice(0,200)}finally{reading=false;update()}};
 update();return {update};
}
