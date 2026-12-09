// SPDX-License-Identifier: MIT
export const LIBRARY_KEY='rhmath.markdown.library.v2';
export const THEMES=['classic','blue','ink','green','warm','purple','slate','rose'];
const MAX_DOCS=30, MAX_TEXT=50000, MAX_HISTORY=5, MAX_JSON=1500000;
const fail=()=>{throw Error('文章库格式或容量无效')};
const string=(s,n)=>typeof s==='string'&&s.length<=n;
const cleanTitle=s=>String(s||'').trim().slice(0,100)||'未命名文章';
export function validateLibrary(raw){
 if(typeof raw!=='string'||raw.length>MAX_JSON)fail();
 const x=JSON.parse(raw);
 if(!x||x.version!==2||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.docs)||!x.docs.length||x.docs.length>MAX_DOCS)fail();
 const ids=new Set();
 const snapshot=d=>{if(!d||!string(d.title,100)||!string(d.folder,80)||!string(d.body,MAX_TEXT)||!THEMES.includes(d.theme)||!Number.isSafeInteger(d.updated)||d.updated<0)fail();return {title:d.title,folder:d.folder,body:d.body,theme:d.theme,updated:d.updated}};
 const docs=x.docs.map(d=>{if(!d||!string(d.id,80)||!d.id||ids.has(d.id)||!Array.isArray(d.history)||d.history.length>MAX_HISTORY)fail();ids.add(d.id);return {id:d.id,...snapshot(d),history:d.history.map(snapshot)}});
 if(!ids.has(x.active))fail();
 return {version:2,revision:x.revision,active:x.active,docs};
}
export function encodeLibrary(x){const raw=JSON.stringify(x);validateLibrary(raw);return raw}
export function newDocument(id,body='',now=Date.now()){return {id,title:'未命名文章',folder:'',body,theme:'classic',updated:now,history:[]}}
export function initialLibrary(id,body='',now=Date.now()){return {version:2,revision:0,active:id,docs:[newDocument(id,body,now)]}}
export function activeDocument(x){return x.docs.find(d=>d.id===x.active)}
export function editDocument(x,fields,now=Date.now()){
 const d=activeDocument(x);const next={...d,title:cleanTitle(fields.title),folder:String(fields.folder||'').trim().slice(0,80),body:fields.body,theme:fields.theme,updated:now};
 if(['title','folder','body','theme'].every(k=>d[k]===next[k]))return x;
 return {...x,docs:x.docs.map(a=>a.id===d.id?next:a)};
}
export function checkpoint(x){
 const d=activeDocument(x);const {id,history,...saved}=d;
 if(history.length&&['title','folder','body','theme'].every(k=>history[0][k]===saved[k]))return x;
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
