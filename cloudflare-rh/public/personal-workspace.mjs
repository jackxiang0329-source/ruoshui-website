import {registryEntries} from './ruoshui-tool-registry.mjs';
import {loadPersonal,savePersonal,toggleFavorite,recordLaunch,setRemember,searchRegistry} from './ruoshui-personal-core.mjs';
const $=id=>document.getElementById(id),rows=registryEntries(),byId=new Map(rows.map(r=>[r.id,r]));
let storage=null;try{storage=window.localStorage}catch{}
let state=loadPersonal(storage,rows),visible=48;
function persist(){const ok=savePersonal(storage,state,rows);$('storageStatus').textContent=ok?'本机偏好已更新。':'浏览器存储不可用，本次偏好仅在页面内保留。'}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
function card(row){
 const item=el('article');item.className='tile tool-card';
 const name=el('h3',row.name),category=el('small',row.category),desc=el('p',row.description),availability=el('p',row.availability);
 const actions=el('div');actions.className='workspace-actions';
 const link=el('a','进入工具');link.href=row.href;
 link.addEventListener('click',()=>{if(state.remember){state=recordLaunch(state,row.id,rows);persist()}});
 const fav=el('button',state.favorites.includes(row.id)?'取消收藏':'收藏');fav.type='button';fav.setAttribute('aria-pressed',String(state.favorites.includes(row.id)));fav.setAttribute('aria-label',(state.favorites.includes(row.id)?'取消收藏 ':'收藏 ')+row.name);
 fav.addEventListener('click',()=>{state=toggleFavorite(state,row.id,rows);persist();render()});
 actions.append(link,fav);item.append(category,name,desc,availability,actions);return item;
}
function renderSaved(id,ids,empty){$(id).replaceChildren(...(ids.length?ids.map(x=>card(byId.get(x))):[el('p',empty)]))}
function render(){
 $('rememberLaunches').checked=state.remember;
 renderSaved('favorites',state.favorites,'尚无收藏。');
 renderSaved('recent',state.recent,state.remember?'尚无从此处启动的工具。':'启动历史未开启。');
 const results=searchRegistry(rows,$('workspaceSearch').value,$('categoryFilter').value);
 $('workspaceDirectory').replaceChildren(...results.slice(0,visible).map(card));
 $('directoryCount').textContent='找到 '+results.length+' 项登记入口；显示 '+Math.min(visible,results.length)+' 项。';
 $('loadMore').hidden=visible>=results.length;
 $('workspaceStatus').textContent=rows.length+' 项登记入口 · 本机偏好，不代表服务已上线';
}
for(const label of [...new Set(rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b,'zh-CN'))){const o=el('option',label);o.value=label;$('categoryFilter').append(o)}
for(const id of ['workspaceSearch','categoryFilter'])$(id).addEventListener(id==='workspaceSearch'?'input':'change',()=>{visible=48;render()});
$('loadMore').addEventListener('click',()=>{visible+=48;render()});
$('rememberLaunches').addEventListener('change',()=>{state=setRemember(state,$('rememberLaunches').checked,rows);persist();render()});
$('clearRecent').addEventListener('click',()=>{state={...state,recent:[]};persist();render()});
$('clearPreferences').addEventListener('click',()=>{if(!confirm('清除本浏览器的收藏和启动历史？其他工具数据不受影响。'))return;state={schema:1,favorites:[],remember:false,recent:[]};persist();render()});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();$('workspaceSearch').focus();$('workspaceSearch').select()}});
window.addEventListener('storage',e=>{if(e.key==='ruoshui.personal.v1'||e.key===null){state=loadPersonal(storage,rows);render()}});
window.addEventListener('pageshow',e=>{if(e.persisted){state=loadPersonal(storage,rows);render()}});
render();

import('./personal-file-refs.mjs').then(m=>m.initPersonalFileRefs()).catch(()=>{$('fileRefStatus').textContent='文件引用模块暂不可用，请进入科研项目中心。';$('fileRefLoad').disabled=true});

import('./personal-model-profile.mjs').then(m=>m.initPersonalModelProfile()).catch(()=>{$('modelProfileStatus').textContent='共享配置模块不可用。';for(const id of ['modelProfileLoad','modelProfileSave','modelProfileClear'])$(id).disabled=true});
