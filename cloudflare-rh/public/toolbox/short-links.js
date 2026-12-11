import {ownSlug,batchTargets,csv} from './short-links-core.mjs';
const $=id=>document.getElementById(id);
let busy=false,historyRows=[],batchRows=[];
const status=t=>{$('status').textContent=t};
async function api(action,data){
 const token=$('token').value;
 if(!token)throw Error('请输入短链接专用管理员令牌');
 const res=await fetch('/api/short-links/'+action,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),credentials:'omit',cache:'no-store',redirect:'error'});
 let out;try{out=await res.json()}catch{throw Error('短链接服务尚未部署或返回异常')}
 if(!res.ok||!out.ok)throw Error(out.error||'请求失败');return out;
}
async function run(fn){if(busy)return;busy=true;for(const id of ['submit','refresh','resolve','batch'])$(id).disabled=true;try{await fn()}catch(e){status(String(e.message||e))}finally{busy=false;for(const id of ['submit','refresh','resolve','batch'])$(id).disabled=false}}
const active=(r,now=Date.now())=>r.revoked_at===null&&(r.expires_at===null||r.expires_at>now)&&(r.max_visits===null||r.visits<r.max_visits);
async function refresh(){
 const out=await api('list');historyRows=out.items;$('historyCsv').disabled=!historyRows.length;
 renderHistory();
 const stats=await api('stats'),v=stats.summary;
 $('stats').textContent='全部 '+v.total+' · 有效 '+v.active+' · 密码保护 '+v.protected+' · 累计访问 '+v.visits;
 $('topLinks').replaceChildren(...stats.top.map(r=>{const li=document.createElement('li');li.textContent=r.slug+' · '+r.visits+' 次';return li}));
}
function renderHistory(){
 const list=$('list'),query=$('linkSearch').value.trim().toLowerCase(),filter=$('linkFilter').value;list.replaceChildren();
 const items=historyRows.filter(r=>(!query||(r.slug+' '+r.target).toLowerCase().includes(query))&&(filter==='all'||filter==='active'&&active(r)||filter==='inactive'&&!active(r)||filter==='protected'&&r.protected===1));
 for(const item of items){
  const li=document.createElement('li'),text=document.createElement('div');
  const url=location.origin+'/s/'+item.slug;
  text.textContent=url+' · '+item.target+' · 访问 '+item.visits+(item.max_visits?' / '+item.max_visits:'')+(item.revoked_at!==null?' · 已停用':item.expires_at!==null&&item.expires_at<=Date.now()?' · 已过期':!active(item)?' · 次数已耗尽':'')+(item.protected?' · 密码保护':'');li.append(text);
  const copy=document.createElement('button');copy.type='button';copy.textContent='复制';copy.addEventListener('click',()=>run(async()=>{await navigator.clipboard.writeText(url);status('已复制')}));li.append(copy);
  if(item.revoked_at===null){const stop=document.createElement('button');stop.type='button';stop.textContent='停用';stop.addEventListener('click',()=>{if(confirm('停用此短链？原后缀不会重新分配。'))run(async()=>{await api('revoke',{slug:item.slug});await refresh();status('已停用')})});li.append(stop)}
  list.append(li);
 }
 if(!items.length){const li=document.createElement('li');li.textContent='没有匹配的链接';list.append(li);}
}
$('create').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 $('result').hidden=true;
 const out=await api('create',{target:$('target').value.trim(),slug:$('slug').value.trim(),days:Number($('days').value),maxVisits:$('max').value?Number($('max').value):null,password:$('accessPassword').value});
 $('accessPassword').value='';
 $('short').value=out.shortUrl;$('result').hidden=false;status('短链接生成成功');
})});
$('refresh').addEventListener('click',()=>run(async()=>{await refresh();status('已刷新')}));
$('copy').addEventListener('click',()=>run(async()=>{await navigator.clipboard.writeText($('short').value);status('已复制')}));

function saveCsv(filename,rows){
 const url=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('resolve').addEventListener('click',()=>run(async()=>{
 $('resolveResult').textContent='';
 const slug=ownSlug($('resolveInput').value,location.origin),out=await api('resolve',{slug});
 $('resolveResult').textContent='原始网址：'+out.item.target+'\n状态：'+(out.active?'有效':'不可用')+'\n访问次数：'+out.item.visits;
 status('还原完成，未访问目标');
}));
$('batch').addEventListener('click',()=>run(async()=>{
 const targets=batchTargets($('batchInput').value),days=Number($('days').value),maxVisits=$('max').value?Number($('max').value):null;
 if(!$('token').value)throw Error('请输入短链接专用管理员令牌');
 batchRows=[];$('batchCsv').disabled=true;$('batchResult').textContent='';
 for(const [i,target] of targets.entries()){
  status('正在处理 '+(i+1)+' / '+targets.length);
  try{const out=await api('create',{target,days,maxVisits});batchRows.push([target,out.shortUrl,'成功']);}
  catch(e){batchRows.push([target,'',String(e.message||e)]);}
  $('batchResult').textContent=batchRows.map(row=>row[0]+' → '+(row[1]||row[2])).join('\n');
 }
 $('batchCsv').disabled=false;status('批量处理完成：'+batchRows.filter(r=>r[1]).length+' / '+targets.length+' 成功');
}));
$('batchCsv').addEventListener('click',()=>saveCsv('ruoshui-short-links-batch.csv',[['原始网址','短链接','结果'],...batchRows]));
$('historyCsv').addEventListener('click',()=>saveCsv('ruoshui-short-links-history.csv',[['短链接','原始网址','创建时间 UTC','到期时间 UTC','访问次数','访问上限','停用时间 UTC'],...historyRows.map(r=>[location.origin+'/s/'+r.slug,r.target,new Date(r.created_at).toISOString(),r.expires_at===null?'':new Date(r.expires_at).toISOString(),r.visits,r.max_visits??'',r.revoked_at===null?'':new Date(r.revoked_at).toISOString()])]));

$('linkSearch').addEventListener('input',renderHistory);
$('linkFilter').addEventListener('change',renderHistory);
