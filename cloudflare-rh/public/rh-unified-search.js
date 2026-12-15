// 统一入口仅索引现有链接，不创建或运行科研任务。
// Same destination can have several labels or contexts in different platform sections.
import {normalizeDirectoryText as normalize,directoryTerms} from './rh-directory-query.js';
import {ALL_TOOLS,TOOL_CATEGORY_LABELS} from './toolbox/toolbox-catalog.js';
import {toolboxSearchEntries} from './toolbox/toolbox-navigation.js';
// Normalize the immutable directory once, then reuse it across queries and pages.
export function createDirectoryIndex(entries){
 const grouped=new Map();
 for(const row of entries){
  if(typeof row?.href!=='string'||typeof row.name!=='string'||!row.name.trim()||typeof row.context!=='string')continue;
  const copy={...row},name=normalize(copy.name),key=normalize([copy.name,copy.context,copy.href,typeof copy.description==='string'?copy.description:''].join(' '));
  if(!grouped.has(copy.href))grouped.set(copy.href,[]);
  grouped.get(copy.href).push({row:copy,name,key});
 }
 return {search(query,limit=60,scope='',offset=0){
  const normalized=normalize(String(query??'').slice(0,160)),terms=directoryTerms(query);
  if(!terms.length&&!scope)return {total:0,rows:[]};
  const matches=[];
  for(const allAliases of grouped.values()){
   // A scoped query may only use aliases registered in that scope.
   const aliases=scope?allAliases.filter(a=>a.row.scope===scope):allAliases;
   if(!aliases.length||!terms.every(t=>aliases.some(a=>a.key.includes(t))))continue;
   const ranked=aliases.map(({row,name,key},index)=>({row,index,rank:terms.filter(t=>!name.includes(t)).length,
    missing:terms.filter(t=>!key.includes(t)).length,exact:!terms.length?2:name===normalized?0:name.startsWith(normalized)?1:2}));
   ranked.sort((a,b)=>a.rank-b.rank||a.missing-b.missing||a.exact-b.exact||a.row.name.localeCompare(b.row.name,'zh-CN')||a.index-b.index);
   const best=ranked[0];matches.push({...best.row,rank:best.rank,exact:best.exact});
  }
  matches.sort((a,b)=>a.rank-b.rank||a.exact-b.exact||a.name.localeCompare(b.name,'zh-CN')||a.href.localeCompare(b.href));
  const count=Number.isSafeInteger(limit)?Math.max(1,Math.min(100,limit)):60;
  const from=Number.isSafeInteger(offset)?Math.max(0,offset):0;
  return {total:matches.length,rows:matches.slice(from,from+count).map(({exact,...row})=>row)};
 }};
}
// Keep the previous pure search API for independent callers.
export function searchEntries(entries,query,limit=60,scope='',offset=0){
 return createDirectoryIndex(entries).search(query,limit,scope,offset);
}
export function isSearchableHref(raw,origin){
 if(raw==='http://127.0.0.1:8765/')return true;
 if(typeof raw!=='string'||!raw.startsWith('/')||raw.startsWith('//')||/[\\\u0000-\u0020\u007f]/u.test(raw))return false;
 try{return new URL(raw,origin).origin===origin}catch{return false}
}
if(typeof document!=='undefined'){
 const input=document.getElementById('rhUnifiedQuery'),results=document.getElementById('rhUnifiedResults'),status=document.getElementById('rhUnifiedStatus');
 const scope=document.getElementById('rhUnifiedScope'),clear=document.getElementById('rhUnifiedClear');
 const pager=document.getElementById('rhUnifiedPager'),previous=document.getElementById('rhUnifiedPrevious'),next=document.getElementById('rhUnifiedNext');
 if(input&&results&&status&&scope&&clear&&pager&&previous&&next){
  const entries=[];
  for(const a of document.querySelectorAll('main section[data-search-scope] a[href]')){
   const raw=a.getAttribute('href');
   // 仅索引本站入口及现有显式本机实验室入口，不引入外站任意网址。
   if(!isSearchableHref(raw,location.origin))continue;
   const context=[a.closest('section')?.querySelector('h2')?.textContent,a.closest('details')?.querySelector('summary')?.textContent,a.closest('article')?.querySelector('h3')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   const description=[a.closest('article')?.querySelector('p')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   entries.push({href:raw,name:a.textContent.trim(),context,description,scope:a.closest('section').dataset.searchScope});
  }
  entries.push(...toolboxSearchEntries(ALL_TOOLS,TOOL_CATEGORY_LABELS).filter(row=>isSearchableHref(row.href,location.origin)));
  const directory=createDirectoryIndex(entries),pageSize=60;
  let offset=0,total=0;
  function render(){
   const query=input.value.trim();results.replaceChildren();results.start=offset+1;
   if(!query&&!scope.value){total=0;results.hidden=true;pager.hidden=true;status.textContent='';return}
   const found=directory.search(query,pageSize,scope.value,offset);total=found.total;
   results.hidden=!found.rows.length;pager.hidden=total<=pageSize;
   previous.disabled=offset===0;next.disabled=offset+pageSize>=total;
   status.textContent=total?'找到 '+total+' 个入口；显示 '+(offset+1)+'–'+(offset+found.rows.length)+' 项。':'没有匹配入口；可尝试其他关键词或浏览完整目录。';
   for(const row of found.rows){
    const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=row.href;a.textContent=row.name;p.textContent=[row.context,row.description].filter(Boolean).join(' · ');p.className='muted';
    li.append(a,p);results.append(li);
   }
  }
  function restart(){offset=0;render()}
  function reset(){input.value='';scope.value='';restart();input.focus()}
  input.addEventListener('input',restart);
  scope.addEventListener('change',restart);
  previous.addEventListener('click',()=>{if(offset>0){offset-=pageSize;render();if(previous.disabled)next.focus()}});
  next.addEventListener('click',()=>{if(offset+pageSize<total){offset+=pageSize;render();if(next.disabled)previous.focus()}});
  clear.addEventListener('click',reset);
  input.addEventListener('keydown',event=>{if(event.key==='Escape'&&(input.value||scope.value)){event.preventDefault();reset()}});
  render();
 }
}
