// SPDX-License-Identifier: MIT
export const LIBRARY_KEY='rhmath.markdown.library.v2';
export const THEMES=['classic','blue','ink','green','warm','purple','slate','rose'];
export const DEFAULT_STYLE=Object.freeze({accent:'',font:16,line:1.8,width:680});
// Restricted CSS subset: selectors are single article elements; no URLs, functions, or global styles.
export function parseArticleCss(css){
 if(typeof css!=='string'||css.length>6000)throw Error('CSS 超限或格式无效');
 const allowed=new Set(['h1','h2','h3','h4','h5','h6','p','blockquote','pre','code','table','th','td','hr','li','a','strong','em']);
 const rules=Object.create(null);let rest=css.trim(),count=0;
 const color=/^(?:#[0-9a-f]{3}|#[0-9a-f]{6}|transparent)$/i;
 const len=/^(?:0|(?:[1-9]|[1-5][0-9]|60)px)$/;
 const enums={'font-weight':['normal','bold','400','500','600','700'],'font-style':['normal','italic'],'text-align':['left','center','right','justify'],'text-decoration':['none','underline','line-through'],'border-style':['none','solid','dashed','dotted']};
 while(rest){
  const m=/^([a-z][a-z0-9]*)\s*\{([^{}]*)\}\s*/.exec(rest);
  if(!m||!allowed.has(m[1])||++count>40)throw Error('只允许单个正文标签 CSS 选择器');
  rest=rest.slice(m[0].length);const declarations=rules[m[1]]??(rules[m[1]]=Object.create(null));
  for(const part of m[2].split(';')){
   if(!part.trim())continue;
   const pair=/^\s*([a-z-]+)\s*:\s*([^:;{}]+)\s*$/.exec(part);
   if(!pair)throw Error('CSS 声明无效');
   const prop=pair[1],v=pair[2].trim();
   const ok=['color','background-color','border-color'].includes(prop)?color.test(v):['font-size','margin-top','margin-bottom','padding','padding-top','padding-bottom','padding-left','padding-right','border-width','border-radius','letter-spacing'].includes(prop)?len.test(v):Object.hasOwn(enums,prop)?enums[prop].includes(v):false;
   if(!ok)throw Error('不支持或不安全的 CSS 声明：'+prop);
   declarations[prop]=v;
  }
 }
 return rules;
}
export function normalizeStyle(value){
 if(value===undefined)return {...DEFAULT_STYLE};
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('样式参数无效');
 const {accent,font,line,width}=value;
 if(typeof accent!=='string'||(accent!==''&&!/^#[0-9a-fA-F]{6}$/.test(accent))||!Number.isInteger(font)||font<12||font>24||typeof line!=='number'||!Number.isFinite(line)||line<1.3||line>2.5||!Number.isInteger(width)||width<320||width>900)throw Error('样式参数无效');
 const css=value.css??'';parseArticleCss(css);
 return {accent,font,line,width,...(css?{css}:{})};
}
export const PUBLISH_PROFILES=Object.freeze(['generic','wechat','zhihu','juejin','csdn']);
export function normalizePublish(value){
 if(value===undefined)return {profile:'generic',toc:false};
 if(!value||!PUBLISH_PROFILES.includes(value.profile)||typeof value.toc!=='boolean')throw Error('发布配置无效');
 return {profile:value.profile,toc:value.toc};
}
export function validatePresets(value){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>30)throw Error('主题数量或格式无效');
 const ids=new Set(),names=new Set();
 return value.map(p=>{
  if(!p||typeof p.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>60||names.has(p.name.trim())||!THEMES.includes(p.theme))throw Error('主题编号、名称或样式无效');
  ids.add(p.id);names.add(p.name.trim());return {id:p.id,name:p.name.trim(),theme:p.theme,style:normalizeStyle(p.style)};
 });
}
export function savePreset(x,preset){
 const list=validatePresets(x.presets),existing=list.find(p=>p.id===preset.id);
 const next=validatePresets(existing?list.map(p=>p.id===preset.id?preset:p):[...list,preset]);
 return {...x,presets:next};
}
export function removePreset(x,id){
 const list=validatePresets(x.presets);if(!list.some(p=>p.id===id))throw Error('主题不存在');
 return {...x,presets:list.filter(p=>p.id!==id)};
}
export function applyPreset(x,id,now=Date.now()){
 const p=validatePresets(x.presets).find(p=>p.id===id);if(!p)throw Error('主题不存在');
 return editDocument(x,{...activeDocument(x),theme:p.theme,style:p.style},now);
}
export function mergePresets(current,incoming,makeId){
 const list=validatePresets(current),ids=new Set(list.map(p=>p.id)),names=new Set(list.map(p=>p.name));let added=0;
 for(const p of validatePresets(incoming)){
  if(list.some(q=>q.name===p.name&&q.theme===p.theme&&JSON.stringify(q.style)===JSON.stringify(p.style)))continue;
  let id=p.id,name=p.name;
  if(ids.has(id))id=makeId();
  if(ids.has(id))throw Error('主题编号冲突');
  for(let n=2;names.has(name);n++){const suffix=' ('+n+')';name=p.name.slice(0,60-suffix.length)+suffix}
  ids.add(id);names.add(name);list.push({...p,id,name});added++;
 }
 return {presets:validatePresets(list),added};
}
// Reusable local raster assets. Article references are copies, not fragile storage pointers.
export function validateAssets(value){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>20)throw Error('图片库最多20张');
 const ids=new Set();
 return value.map(a=>{
  if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(a.id)||ids.has(a.id)||typeof a.name!=='string'||!a.name.trim()||a.name.trim().length>80||typeof a.data!=='string'||a.data.length>36000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(a.data))throw Error('图片库记录格式无效');
  ids.add(a.id);return {id:a.id,name:a.name.trim(),data:a.data};
 });
}
export function mergeAssets(current,incoming,makeId){
 const assets=validateAssets(current),ids=new Set(assets.map(a=>a.id));let added=0;
 for(const a of validateAssets(incoming)){
  if(assets.some(b=>b.data===a.data))continue;
  const id=ids.has(a.id)?makeId():a.id;
  if(ids.has(id))throw Error('图片编号冲突');
  ids.add(id);assets.push({...a,id});added++;
 }
 return {assets:validateAssets(assets),added};
}
export function addAsset(x,asset){
 const result=mergeAssets(x.assets,[asset],()=>{throw Error('图片编号冲突')});
 const next={...x,assets:result.assets};encodeLibrary(next);return next;
}
export function renameAsset(x,id,name){
 const assets=validateAssets(x.assets);if(!assets.some(a=>a.id===id))throw Error('图片不存在');
 return {...x,assets:validateAssets(assets.map(a=>a.id===id?{...a,name}:a))};
}
export function removeAsset(x,id){
 const assets=validateAssets(x.assets);if(!assets.some(a=>a.id===id))throw Error('图片不存在');
 return {...x,assets:assets.filter(a=>a.id!==id)};
}
export function assetMarkdown(asset){
 const [a]=validateAssets([asset]);
 const alt=a.name.replace(/[\\\[\]\r\n\x00-\x1f]/g,' ').trim()||'图片';
 return '\n!['+alt+']('+a.data+')\n';
}
const MAX_DOCS=30, MAX_TEXT=50000, MAX_HISTORY=5, MAX_JSON=1500000;
const fail=()=>{throw Error('文章库格式或容量无效')};
const string=(s,n)=>typeof s==='string'&&s.length<=n;
const cleanTitle=s=>String(s||'').trim().slice(0,100)||'未命名文章';
export function validateLibrary(raw){
 if(typeof raw!=='string'||raw.length>MAX_JSON)fail();
 const x=JSON.parse(raw);
 if(!x||x.version!==2||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.docs)||!x.docs.length||x.docs.length>MAX_DOCS)fail();
 const ids=new Set();
 const snapshot=d=>{if(!d||!string(d.title,100)||!string(d.folder,80)||!string(d.body,MAX_TEXT)||!THEMES.includes(d.theme)||!Number.isSafeInteger(d.updated)||d.updated<0)fail();return {title:d.title,folder:d.folder,body:d.body,theme:d.theme,style:normalizeStyle(d.style),publish:normalizePublish(d.publish),updated:d.updated}};
 const docs=x.docs.map(d=>{if(!d||!string(d.id,80)||!d.id||ids.has(d.id)||!Array.isArray(d.history)||d.history.length>MAX_HISTORY)fail();ids.add(d.id);return {id:d.id,...snapshot(d),history:d.history.map(snapshot)}});
 if(!ids.has(x.active))fail();
 return {version:2,revision:x.revision,active:x.active,docs,presets:validatePresets(x.presets),assets:validateAssets(x.assets)};
}
export function encodeLibrary(x){const raw=JSON.stringify(x);validateLibrary(raw);return raw}
export function newDocument(id,body='',now=Date.now()){return {id,title:'未命名文章',folder:'',body,theme:'classic',style:{...DEFAULT_STYLE},publish:normalizePublish(),updated:now,history:[]}}
export function initialLibrary(id,body='',now=Date.now()){return {version:2,revision:0,active:id,docs:[newDocument(id,body,now)],presets:[],assets:[]}}
export function activeDocument(x){return x.docs.find(d=>d.id===x.active)}
export function editDocument(x,fields,now=Date.now()){
 const d=activeDocument(x);const next={...d,title:cleanTitle(fields.title),folder:String(fields.folder||'').trim().slice(0,80),body:fields.body,theme:fields.theme,style:normalizeStyle(fields.style??d.style),publish:normalizePublish(fields.publish??d.publish),updated:now};
 if(['title','folder','body','theme'].every(k=>d[k]===next[k])&&JSON.stringify(d.style)===JSON.stringify(next.style)&&JSON.stringify(d.publish)===JSON.stringify(next.publish))return x;
 return {...x,docs:x.docs.map(a=>a.id===d.id?next:a)};
}
export function checkpoint(x){
 const d=activeDocument(x);const {id,history,...saved}=d;
 if(history.length&&['title','folder','body','theme'].every(k=>history[0][k]===saved[k])&&JSON.stringify(history[0].style)===JSON.stringify(saved.style)&&JSON.stringify(history[0].publish)===JSON.stringify(saved.publish))return x;
 return {...x,docs:x.docs.map(a=>a.id===id?{...a,history:[saved,...history].slice(0,MAX_HISTORY)}:a)};
}
export function restoreCheckpoint(x,index,now=Date.now()){
 const d=activeDocument(x),v=d.history[index];if(!v)throw Error('版本不存在');
 // Restore without discarding the current draft: preserve a new checkpoint first.
 return editDocument(checkpoint(x),v,now);
}
export function addDocument(x,id,body='',now=Date.now()){
 if(x.docs.length>=MAX_DOCS||x.docs.some(d=>d.id===id))throw Error('文章数量上限或编号冲突');
 return {...x,active:id,docs:[...x.docs,newDocument(id,body,now)]};
}
export function removeDocument(x,id,replacementId,now=Date.now()){
 if(!x.docs.some(d=>d.id===id))throw Error('文章不存在');
 const docs=x.docs.filter(d=>d.id!==id);
 if(!docs.length)return {...x,active:replacementId,docs:[newDocument(replacementId,'',now)]};
 return {...x,active:x.active===id?docs[0].id:x.active,docs};
}
export function persistLibrary(storage,expectedRaw,x){
 // LocalStorage has no atomic cross-tab compare-and-swap; detect observed changes, never silently overwrite.
 if(storage.getItem(LIBRARY_KEY)!==expectedRaw)throw Error('另一窗口已更新文章库，请先导出当前备份，再重新加载');
 const next={...x,revision:x.revision+1};
 const raw=encodeLibrary(next);storage.setItem(LIBRARY_KEY,raw);return {next,raw};
}

export function mergeBackup(current,raw,makeId){
 const incoming=validateLibrary(raw),ids=new Set(current.docs.map(d=>d.id));
 const additions=[];
 for(const doc of incoming.docs){
  const same=current.docs.find(d=>d.id===doc.id);
  if(same&&JSON.stringify(same)===JSON.stringify(doc))continue;
  // A prior conflict may already have been imported under a new ID. Avoid creating another identical copy on every sync.
  if(same&&current.docs.some(other=>JSON.stringify({...other,id:doc.id})===JSON.stringify(doc)))continue;
  let id=doc.id;
  if(ids.has(id)){id=makeId();if(ids.has(id)||typeof id!=='string'||!id||id.length>80)throw Error('导入编号冲突')}
  ids.add(id);additions.push({...doc,id});
 }
 const merged=mergePresets(current.presets,incoming.presets,makeId);
 const images=mergeAssets(current.assets,incoming.assets,makeId);
 const next={...current,docs:[...current.docs,...additions],presets:merged.presets,assets:images.assets};
 encodeLibrary(next);return {next,added:additions.length,presetsAdded:merged.added,assetsAdded:images.added};
}

// Recovery imports only the explicitly captured draft, not the possibly damaged inner library.
// Never overwrite an existing document, its history or the active storage revision.
export function recoverEmergencyDraft(current,raw,newId,now=Date.now()){
 if(typeof raw!=='string'||raw.length>12000000)throw Error('应急快照文件超限');
 const input=JSON.parse(raw);
 if(!input||input.format!=='rhmath-mdnice-recovery-v1'||!['manual','storage-conflict','storage-error','capacity'].includes(input.reason))throw Error('不是受支持的 RHMath 应急快照');
 const d=input.draft;
 if(!d||typeof d.body!=='string'||d.body.length>MAX_TEXT||!string(d.title,100)||!string(d.folder,80)||!THEMES.includes(d.theme))throw Error('应急草稿字段无效');
 const style=normalizeStyle(d.style),publish=normalizePublish(d.publish);
 if(typeof newId!=='string'||!newId||newId.length>80||current.docs.some(x=>x.id===newId))throw Error('恢复文章编号冲突');
 const next=editDocument(addDocument(current,newId,'',now),{title:('恢复 · '+d.title).slice(0,100),folder:d.folder,body:d.body,theme:d.theme,style,publish},now);
 encodeLibrary(next);return next;
}
// A normal file import replaces the body only after retaining the previous document.
export function importMarkdownDraft(current,body,now=Date.now()){
 if(typeof body!=='string'||body.length>MAX_TEXT)throw Error('正文超过5万字符');
 if(activeDocument(current).body===body)return current;
 const next=editDocument(checkpoint(current),{...activeDocument(current),body},now);
 encodeLibrary(next);return next;
}
