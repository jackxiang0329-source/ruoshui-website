// 统一入口仅索引现有链接，不创建或运行科研任务。
export function searchEntries(entries,query,limit=60){
 const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('zh-CN');
 const terms=[...new Set(normalize(query).trim().split(/\s+/u).filter(Boolean))];
 if(!terms.length)return {total:0,rows:[]};
 const best=new Map();
 const compare=(a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'zh-CN')||a.href.localeCompare(b.href);
 for(const row of entries){
  if(!row||typeof row.href!=='string'||typeof row.name!=='string'||!row.name.trim())continue;
  const key=normalize([row.name,row.context,row.href].join(' '));
  if(!terms.every(t=>key.includes(t)))continue;
  const name=normalize(row.name);
  const match={...row,rank:terms.filter(t=>!name.includes(t)).length};
  const prior=best.get(row.href);
  if(!prior||compare(match,prior)<0)best.set(row.href,match);
 }
 const matches=[...best.values()].sort(compare);
 const size=Number.isFinite(limit)?Math.max(1,Math.min(100,Math.trunc(limit))):60;
 return {total:matches.length,rows:matches.slice(0,size)};
}
export function isSearchableHref(raw,origin){
 if(raw==='http://127.0.0.1:8765/')return true;
 if(typeof raw!=='string'||!raw.startsWith('/')||raw.startsWith('//')||/[\\\u0000-\u0020\u007f]/u.test(raw))return false;
 try{return new URL(raw,origin).origin===origin}catch{return false}
}
if(typeof document!=='undefined'){
 const input=document.getElementById('rhUnifiedQuery'),results=document.getElementById('rhUnifiedResults'),status=document.getElementById('rhUnifiedStatus');
 if(input&&results&&status){
  const entries=[];let registryState='idle';
  for(const a of document.querySelectorAll('main section a[href]')){
   const raw=a.getAttribute('href');
   // 仅索引本站入口及现有显式本机实验室入口，不引入外站任意网址。
   if(!isSearchableHref(raw,location.origin))continue;
   const context=[a.closest('section')?.querySelector('h2')?.textContent,a.closest('details')?.querySelector('summary')?.textContent,a.closest('article')?.querySelector('h3')?.textContent,a.closest('article')?.querySelector('p')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   entries.push({href:raw,name:a.textContent.trim(),context});
  }
  function render(){
   const query=input.value.trim();results.replaceChildren();
   if(!query){results.hidden=true;status.textContent='';return}
   if(registryState==='idle'){
    registryState='loading';
    import('./ruoshui-tool-registry.mjs').then(m=>{
     entries.push(...m.registrySearchEntries().filter(row=>isSearchableHref(row.href,location.origin)));
     registryState='ready';render();
    }).catch(()=>{registryState='unavailable';render()});
   }
   const found=searchEntries(entries,query);
   results.hidden=found.rows.length===0;
   status.textContent=found.total?'找到 '+found.total+' 个入口'+(found.total>found.rows.length?'；显示前 '+found.rows.length+' 个，请缩小关键词。':'。'):'没有匹配入口；可尝试其他关键词或浏览完整目录。';
   if(registryState==='loading')status.textContent+=' 正在加载完整工具目录。';
   if(registryState==='unavailable')status.textContent+=' 完整工具目录暂不可用，仍可使用当前页面入口。';
   for(const row of found.rows){
    const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=row.href;a.textContent=row.name;p.textContent=row.context;p.className='muted';
    li.append(a,p);results.append(li);
   }
  }
  input.addEventListener('input',render);render();
 }
}
