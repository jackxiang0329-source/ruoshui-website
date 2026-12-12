import {ownSlug,batchTargets,csv,importTargets,duplicateKey} from './short-links-core.mjs';
import {shortQr,qrSvg,paintQr} from './short-links-qr.mjs';
import {makeShortChallenge} from './short-links-challenge.mjs';
const $=id=>document.getElementById(id);
const challenge=makeShortChallenge('short_create',t=>$('challengeStatus').textContent=t);
$('createChallenge').addEventListener('click',()=>challenge.open());
let busy=false,historyRows=[],batchRows=[];
const status=t=>{$('status').textContent=t};
async function riskConsent(){
 const r=await fetch('/api/short-links/challenge',{credentials:'omit',cache:'no-store',redirect:'error'});
 const config=await r.json();if(!r.ok||!config.ok||typeof config.reputationEnabled!=='boolean')throw Error(config.error||'信誉查询配置不可用');
 $('reputationNotice').hidden=!config.reputationEnabled;
 if(config.reputationEnabled&&!$('reputationConsent').checked)throw Error('请阅读并同意本次网址信誉查询后重新提交');
 const consent=config.reputationEnabled?{reputationConsent:true}:{};
 $('reputationConsent').checked=false;
 return consent;
}
async function api(action,data){
 const admin=$('accountMode').value==='admin',token=$('token').value;
 if(admin&&!token)throw Error('请输入短链接专用管理员令牌');
 const res=await fetch('/api/short-links/'+action,{method:data?'POST':'GET',headers:{...(admin?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),credentials:admin?'omit':'same-origin',cache:'no-store',redirect:'error'});
 if([401,403].includes(res.status))clearWorkspace();
 let out;try{out=await res.json()}catch{throw Error('短链接服务尚未部署或返回异常')}
 if(!res.ok||!out.ok)throw Error(out.error||'请求失败');return out;
}
async function run(fn){if(busy)return;busy=true;for(const id of ['submit','refresh','resolve','batch','accountMode','token','importCsv','createChallenge'])$(id).disabled=true;try{await fn()}catch(e){status(String(e.message||e))}finally{busy=false;for(const id of ['submit','refresh','resolve','batch','accountMode','token','importCsv','createChallenge'])$(id).disabled=false}}
const active=(r,now=Date.now())=>!r.owner_blocked&&r.blocked_at===null&&!r.domain_blocked&&r.revoked_at===null&&(r.expires_at===null||r.expires_at>now)&&(r.max_visits===null||r.visits<r.max_visits);
async function refresh(){
 const out=await api('list');historyRows=out.items;$('historyCsv').disabled=!historyRows.length;
 renderHistory();
 const stats=await api('stats'),v=stats.summary;
 renderTrend(stats.trend);
 $('stats').textContent='全部 '+v.total+' · 有效 '+v.active+' · 密码保护 '+v.protected+' · 累计访问 '+v.visits+(stats.quota?' · 今日额度 '+stats.quota.dailyUsed+'/'+stats.quota.dailyLimit+' · 累计额度 '+stats.quota.totalUsed+'/'+stats.quota.totalLimit+(stats.quota.blocked?' · 账户已封禁':''):'');
 $('topLinks').replaceChildren(...stats.top.map(r=>{const li=document.createElement('li');li.textContent=r.slug+' · '+r.visits+' 次';return li}));
}
function renderHistory(){
 const list=$('list'),query=$('linkSearch').value.trim().toLowerCase(),filter=$('linkFilter').value;list.replaceChildren();
 const items=historyRows.filter(r=>(!query||(r.slug+' '+r.target).toLowerCase().includes(query))&&(filter==='all'||filter==='active'&&active(r)||filter==='inactive'&&!active(r)||filter==='protected'&&r.protected===1));
 for(const item of items){
  const li=document.createElement('li'),text=document.createElement('div');
  const url=location.origin+'/s/'+item.slug;
  text.textContent=url+' · '+item.target+' · 访问 '+item.visits+(item.max_visits?' / '+item.max_visits:'')+(item.owner_blocked?' · 账户封禁':item.blocked_at!==null||item.domain_blocked?' · 审核封禁':item.revoked_at!==null?' · 已停用':item.expires_at!==null&&item.expires_at<=Date.now()?' · 已过期':!active(item)?' · 次数已耗尽':'')+(item.protected?' · 密码保护':'');li.append(text);
  const copy=document.createElement('button');copy.type='button';copy.textContent='复制';copy.addEventListener('click',()=>run(async()=>{await navigator.clipboard.writeText(url);status('已复制')}));li.append(copy);
  const qr=document.createElement('button');qr.type='button';qr.textContent='二维码';qr.addEventListener('click',()=>showQr(url));li.append(qr);
  if(item.revoked_at===null){const stop=document.createElement('button');stop.type='button';stop.textContent='停用';stop.addEventListener('click',()=>{if(confirm('停用此短链？原后缀不会重新分配。'))run(async()=>{await api('revoke',{slug:item.slug});await refresh();status('已停用')})});li.append(stop)}
  list.append(li);
 }
 if(!items.length){const li=document.createElement('li');li.textContent='没有匹配的链接';list.append(li);}
}
$('create').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 $('result').hidden=true;
 const out=await api('create',{target:$('target').value.trim(),slug:$('slug').value.trim(),days:Number($('days').value),maxVisits:$('max').value?Number($('max').value):null,password:$('accessPassword').value,...await riskConsent(),...($('accountMode').value==='admin'?{}:await challenge.take())});
 $('accessPassword').value='';$('reputationConsent').checked=false;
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
 if($('accountMode').value==='admin'&&!$('token').value)throw Error('请输入短链接专用管理员令牌');
 if($('accountMode').value!=='admin'&&await challenge.config())throw Error('当前启用人机验证，普通用户请逐条验证后生成');
 const consent=await riskConsent();
 $('reputationConsent').checked=false;
 batchRows=[];$('batchCsv').disabled=true;$('batchResult').textContent='';
 const seen=new Set();
 for(const [i,target] of targets.entries()){
  status('正在处理 '+(i+1)+' / '+targets.length);
  const key=duplicateKey(target);
  if(seen.has(key)){batchRows.push([target,'','批内重复，已跳过']);}
  else try{seen.add(key);const out=await api('create',{target,days,maxVisits,...consent});batchRows.push([target,out.shortUrl,'成功']);}
  catch(e){batchRows.push([target,'',String(e.message||e)]);}
  $('batchResult').textContent=batchRows.map(row=>row[0]+' → '+(row[1]||row[2])).join('\n');
 }
 $('batchCsv').disabled=false;status('批量处理完成：'+batchRows.filter(r=>r[1]).length+' / '+targets.length+' 成功');
}));
$('batchCsv').addEventListener('click',()=>saveCsv('ruoshui-short-links-batch.csv',[['原始网址','短链接','结果'],...batchRows]));
$('historyCsv').addEventListener('click',()=>saveCsv('ruoshui-short-links-history.csv',[['短链接','原始网址','创建时间 UTC','到期时间 UTC','访问次数','访问上限','停用时间 UTC'],...historyRows.map(r=>[location.origin+'/s/'+r.slug,r.target,new Date(r.created_at).toISOString(),r.expires_at===null?'':new Date(r.expires_at).toISOString(),r.visits,r.max_visits??'',r.revoked_at===null?'':new Date(r.revoked_at).toISOString()])]));

$('linkSearch').addEventListener('input',renderHistory);
$('linkFilter').addEventListener('change',renderHistory);

function renderTrend(rows){
 const el=$('trend');el.replaceChildren();
 if(!Array.isArray(rows))return;
 const max=Math.max(1,...rows.map(r=>r.visits??0));
 for(const r of rows){
  const line=document.createElement('div');line.className='trend-row';
  const date=document.createElement('span');date.textContent=r.date;
  const bar=document.createElement(r.visits===null?'span':'meter');
  if(r.visits===null){bar.textContent='暂无记录'}else{bar.min=0;bar.max=max;bar.value=r.visits;bar.setAttribute('aria-label',r.date+'：'+r.visits+'次')}
  const value=document.createElement('span');value.textContent=r.visits===null?'—':String(r.visits);
  line.append(date,bar,value);el.append(line);
 }
}
$('importCsv').addEventListener('change',()=>run(async()=>{
 const input=$('importCsv'),file=input.files?.[0];if(!file)return;
 try{
  if(file.size>65536)throw Error('CSV 文件超过 64 KiB');
  const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  const urls=importTargets(data);$('batchInput').value=urls.join('\n');status('已导入 '+urls.length+' 条，检查列表后手动批量生成');
 }finally{input.value=''}
}));

let currentQr=null,currentPng=null;
function resetQr(){
 currentQr=null;currentPng=null;$('qrCanvas').hidden=true;$('qrPng').disabled=true;$('qrSvg').disabled=true;
}
function generateQr(){
 resetQr();try{
  const q=shortQr($('qrInput').value,location.origin,{level:$('qrLevel').value,ink:$('qrInk').value,scale:Number($('qrScale').value)});
  paintQr($('qrCanvas'),q);currentQr=q;$('qrCanvas').hidden=false;$('qrSvg').disabled=false;
  // Encode before the download click, preserving the browser's user activation.
  $('qrCanvas').toBlob(blob=>{if(currentQr!==q)return;if(!blob){$('qrStatus').textContent='PNG 编码失败，请重新生成';return}currentPng=blob;$('qrPng').disabled=false},'image/png');
  $('qrStatus').textContent='本地生成完成：'+q.pixels+' × '+q.pixels+' 像素';
 }catch(e){$('qrStatus').textContent=String(e.message||e)}
}
function showQr(url){$('qrInput').value=url;generateQr();$('qrSection').scrollIntoView({block:'start'});}
function saveQrBlob(blob,name){
 if(!blob){$('qrStatus').textContent='导出失败，请重试';return}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('qrFromResult').addEventListener('click',()=>showQr($('short').value));
$('qrGenerate').addEventListener('click',generateQr);
for(const id of ['qrInput','qrLevel','qrInk','qrScale'])$(id).addEventListener(id==='qrInput'?'input':'change',()=>{resetQr();$('qrStatus').textContent='参数已更改，请重新生成'});
$('qrSvg').addEventListener('click',()=>{if(currentQr)saveQrBlob(new Blob([qrSvg(currentQr)],{type:'image/svg+xml'}),'ruoshui-short-link.svg')});
$('qrPng').addEventListener('click',()=>{if(currentQr&&currentPng)saveQrBlob(currentPng,'ruoshui-short-link.png')});

function clearWorkspace(){
 challenge.clear();$('challengeStatus').textContent='';$('reputationConsent').checked=false;
 historyRows=[];batchRows=[];
 for(const id of ['list','topLinks','trend','resolveResult','batchResult'])$(id).replaceChildren();
 $('stats').textContent='刷新后显示当前空间摘要。';
 for(const id of ['historyCsv','batchCsv'])$(id).disabled=true;
 $('result').hidden=true;$('short').value='';$('accessPassword').value='';
 $('target').value='';$('slug').value='';$('batchInput').value='';$('resolveInput').value='';$('linkSearch').value='';
 $('qrInput').value='';resetQr();$('qrStatus').textContent='';
}
function switchMode(){
 clearWorkspace();$('token').value='';
 $('adminCredentials').hidden=$('accountMode').value!=='admin';
 $('accountHint').hidden=$('accountMode').value==='admin';
 $('memberChallenge').hidden=$('accountMode').value==='admin';
 status('已切换管理空间，请重新加载');
}
$('accountMode').addEventListener('change',switchMode);
$('token').addEventListener('change',clearWorkspace);
