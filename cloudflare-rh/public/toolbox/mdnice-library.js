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
const MAX_DOCS=30, MAX_TEXT=50000, MAX_HISTORY=5, MAX_JSON=1500000;
const fail=()=>{throw Error('文章库格式或容量无效')};
const string=(s,n)=>typeof s==='string'&&s.length<=n;
const cleanTitle=s=>String(s||'').trim().slice(0,100)||'未命名文章';
export function validateLibrary(raw){
 if(typeof raw!=='string'||raw.length>MAX_JSON)fail();
 const x=JSON.parse(raw);
 if(!x||x.version!==2||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.docs)||!x.docs.length||x.docs.length>MAX_DOCS)fail();
 const ids=new Set();
 const snapshot=d=>{if(!d||!string(d.title,100)||!string(d.folder,80)||!string(d.body,MAX_TEXT)||!THEMES.includes(d.theme)||!Number.isSafeInteger(d.updated)||d.updated<0)fail();return {title:d.title,folder:d.folder,body:d.body,theme:d.theme,style:normalizeStyle(d.style),updated:d.updated}};
 const docs=x.docs.map(d=>{if(!d||!string(d.id,80)||!d.id||ids.has(d.id)||!Array.isArray(d.history)||d.history.length>MAX_HISTORY)fail();ids.add(d.id);return {id:d.id,...snapshot(d),history:d.history.map(snapshot)}});
 if(!ids.has(x.active))fail();
 return {version:2,revision:x.revision,active:x.active,docs};
}
export function encodeLibrary(x){const raw=JSON.stringify(x);validateLibrary(raw);return raw}
export function newDocument(id,body='',now=Date.now()){return {id,title:'未命名文章',folder:'',body,theme:'classic',style:{...DEFAULT_STYLE},updated:now,history:[]}}
export function initialLibrary(id,body='',now=Date.now()){return {version:2,revision:0,active:id,docs:[newDocument(id,body,now)]}}
export function activeDocument(x){return x.docs.find(d=>d.id===x.active)}
export function editDocument(x,fields,now=Date.now()){
 const d=activeDocument(x);const next={...d,title:cleanTitle(fields.title),folder:String(fields.folder||'').trim().slice(0,80),body:fields.body,theme:fields.theme,style:normalizeStyle(fields.style??d.style),updated:now};
 if(['title','folder','body','theme'].every(k=>d[k]===next[k])&&JSON.stringify(d.style)===JSON.stringify(next.style))return x;
 return {...x,docs:x.docs.map(a=>a.id===d.id?next:a)};
}
export function checkpoint(x){
 const d=activeDocument(x);const {id,history,...saved}=d;
 if(history.length&&['title','folder','body','theme'].every(k=>history[0][k]===saved[k])&&JSON.stringify(history[0].style)===JSON.stringify(saved.style))return x;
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
  let id=doc.id;
  if(ids.has(id)){id=makeId();if(ids.has(id)||typeof id!=='string'||!id||id.length>80)throw Error('导入编号冲突')}
  ids.add(id);additions.push({...doc,id});
 }
 const next={...current,docs:[...current.docs,...additions]};
 encodeLibrary(next);return {next,added:additions.length};
}
