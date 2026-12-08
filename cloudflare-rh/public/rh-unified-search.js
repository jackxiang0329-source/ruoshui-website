// 统一入口仅索引现有链接，不创建或运行科研任务。
// Same destination can have several labels or contexts in different platform sections.
import {normalizeDirectoryText as normalize,directoryTerms} from './rh-directory-query.js';
import {ALL_TOOLS,TOOL_CATEGORY_LABELS} from './toolbox/toolbox-catalog.js';
import {toolboxSearchEntries} from './toolbox/toolbox-navigation.js';
export function searchEntries(entries,query,limit=60,scope=''){
 const normalized=normalize(String(query).slice(0,160)),terms=directoryTerms(query);
 if(!terms.length)return {total:0,rows:[]};
 const grouped=new Map(),matches=[];
 for(const row of entries){
  if(typeof row?.href!=='string'||typeof row.name!=='string'||!row.name.trim()||typeof row.context!=='string'||(scope&&row.scope!==scope))continue;
  const name=normalize(row.name),key=normalize([row.name,row.context,row.href,typeof row.description==='string'?row.description:''].join(' '));
  if(!grouped.has(row.href))grouped.set(row.href,[]);
  grouped.get(row.href).push({row,name,key});
 }
 for(const aliases of grouped.values()){
  // Match each term across all known aliases; do not require a particular directory label.
  if(!terms.every(t=>aliases.some(a=>a.key.includes(t))))continue;
  const ranked=aliases.map(({row,name,key},index)=>({row,index,rank:terms.filter(t=>!name.includes(t)).length,
   missing:terms.filter(t=>!key.includes(t)).length,exact:name===normalized?0:name.startsWith(normalized)?1:2}));
  ranked.sort((a,b)=>a.rank-b.rank||a.missing-b.missing||a.exact-b.exact||a.index-b.index);
  const best=ranked[0];matches.push({...best.row,rank:best.rank,exact:best.exact});
 }
 matches.sort((a,b)=>a.rank-b.rank||a.exact-b.exact||a.name.localeCompare(b.name,'zh-CN')||a.href.localeCompare(b.href));
 const count=Number.isSafeInteger(limit)?Math.max(1,Math.min(100,limit)):60;
 return {total:matches.length,rows:matches.slice(0,count).map(({exact,...row})=>row)};
}
if(typeof document!=='undefined'){
 const input=document.getElementById('rhUnifiedQuery'),results=document.getElementById('rhUnifiedResults'),status=document.getElementById('rhUnifiedStatus');
 const scope=document.getElementById('rhUnifiedScope'),clear=document.getElementById('rhUnifiedClear');
 if(input&&results&&status&&scope&&clear){
  const entries=[];
  for(const a of document.querySelectorAll('main section[data-search-scope] a[href]')){
   const raw=a.getAttribute('href'),url=new URL(raw,location.origin);
   // 仅索引本站入口及现有显式本机实验室入口，不引入外站任意网址。
   if(!(raw.startsWith('/')&&!raw.startsWith('//')&&url.origin===location.origin)&&raw!=='http://127.0.0.1:8765/')continue;
   const context=[a.closest('section')?.querySelector('h2')?.textContent,a.closest('details')?.querySelector('summary')?.textContent,a.closest('article')?.querySelector('h3')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   const description=[a.closest('article')?.querySelector('p')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   entries.push({href:raw,name:a.textContent.trim(),context,description,scope:a.closest('section').dataset.searchScope});
  }
  entries.push(...toolboxSearchEntries(ALL_TOOLS,TOOL_CATEGORY_LABELS));
  function render(){
   const query=input.value.trim();results.replaceChildren();
   if(!query){results.hidden=true;status.textContent='';return}
   const found=searchEntries(entries,query,60,scope.value);
   results.hidden=found.rows.length===0;
   status.textContent=found.total?'找到 '+found.total+' 个入口'+(found.total>found.rows.length?'；显示前 '+found.rows.length+' 个，请缩小关键词。':'。'):'没有匹配入口；可尝试其他关键词或浏览完整目录。';
   for(const row of found.rows){
    const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=row.href;a.textContent=row.name;p.textContent=[row.context,row.description].filter(Boolean).join(' · ');p.className='muted';
    li.append(a,p);results.append(li);
   }
  }
  function reset(){input.value='';scope.value='';render();input.focus()}
  input.addEventListener('input',render);
  scope.addEventListener('change',render);
  clear.addEventListener('click',reset);
  input.addEventListener('keydown',event=>{if(event.key==='Escape'&&(input.value||scope.value)){event.preventDefault();reset()}});
  render();
 }
}
