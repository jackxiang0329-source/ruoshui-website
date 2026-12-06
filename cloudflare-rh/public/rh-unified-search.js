// 统一入口仅索引现有链接，不创建或运行科研任务。
export function searchEntries(entries,query,limit=60){
 const terms=String(query).normalize('NFKC').toLocaleLowerCase('zh-CN').trim().split(/\s+/u).filter(Boolean);
 if(!terms.length)return {total:0,rows:[]};
 const seen=new Set(),matches=[];
 for(const row of entries){
  if(typeof row.href!=='string'||seen.has(row.href))continue;
  const key=[row.name,row.context,row.href].join(' ').normalize('NFKC').toLocaleLowerCase('zh-CN');
  if(!terms.every(t=>key.includes(t)))continue;
  seen.add(row.href);
  const name=row.name.normalize('NFKC').toLocaleLowerCase('zh-CN');
  matches.push({...row,rank:terms.filter(t=>!name.includes(t)).length});
 }
 matches.sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,'zh-CN'));
 return {total:matches.length,rows:matches.slice(0,Math.max(1,Math.min(100,limit)))};
}
if(typeof document!=='undefined'){
 const input=document.getElementById('rhUnifiedQuery'),results=document.getElementById('rhUnifiedResults'),status=document.getElementById('rhUnifiedStatus');
 if(input&&results&&status){
  const entries=[];
  for(const a of document.querySelectorAll('main section a[href]')){
   const raw=a.getAttribute('href'),url=new URL(raw,location.origin);
   // 仅索引本站入口及现有显式本机实验室入口，不引入外站任意网址。
   if(!(raw.startsWith('/')&&!raw.startsWith('//')&&url.origin===location.origin)&&raw!=='http://127.0.0.1:8765/')continue;
   const context=[a.closest('section')?.querySelector('h2')?.textContent,a.closest('details')?.querySelector('summary')?.textContent,a.closest('article')?.querySelector('h3')?.textContent,a.closest('li')?.querySelector('p')?.textContent].filter(Boolean).join(' · ');
   entries.push({href:raw,name:a.textContent.trim(),context});
  }
  function render(){
   const query=input.value.trim();results.replaceChildren();
   if(!query){results.hidden=true;status.textContent='';return}
   const found=searchEntries(entries,query);
   results.hidden=found.rows.length===0;
   status.textContent=found.total?'找到 '+found.total+' 个入口'+(found.total>found.rows.length?'；显示前 '+found.rows.length+' 个，请缩小关键词。':'。'):'没有匹配入口；可尝试其他关键词或浏览完整目录。';
   for(const row of found.rows){
    const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
    a.href=row.href;a.textContent=row.name;p.textContent=row.context;p.className='muted';
    li.append(a,p);results.append(li);
   }
  }
  input.addEventListener('input',render);render();
 }
}
