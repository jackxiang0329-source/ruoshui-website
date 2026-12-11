import {ownSlug} from './short-links-core.mjs';
import {makeShortChallenge} from './short-links-challenge.mjs';
const $=id=>document.getElementById(id);
const challenge=makeShortChallenge('short_report',t=>$('challengeStatus').textContent=t);
$('reportChallenge').addEventListener('click',()=>challenge.open());
let busy=false,loadedOwner=null;
function resetOwner(){loadedOwner=null;$('ownerSave').disabled=true;$('ownerStatus').textContent='请加载账户策略';}
const allButtons=()=>Array.from(document.querySelectorAll('button'));
function clear(){for(const id of ['reports','domains','audit'])$(id).replaceChildren();$('token').value='';$('modSlug').value='';$('domain').value='';$('ownerSlug').value='';resetOwner()}
async function api(action,data,admin){
 const token=$('token').value;if(admin&&!token)throw Error('请输入独立审核令牌');
 const response=await fetch('/api/short-links/'+action,{method:data?'POST':'GET',headers:{...(admin?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),credentials:'omit',cache:'no-store',redirect:'error'});
 if(admin&&response.status===401)clear();
 let out;try{out=await response.json()}catch{throw Error('审核服务未部署或返回异常')}
 if(!response.ok||!out.ok)throw Error(out.error||'请求失败');return out;
}
async function run(id,fn){if(busy)return;busy=true;for(const b of allButtons())b.disabled=true;$('token').disabled=true;try{await fn();}catch(e){$(id).textContent=String(e.message||e)}finally{busy=false;for(const b of allButtons())b.disabled=false;$('ownerSave').disabled=!loadedOwner;$('token').disabled=false}}
function textRow(el,text){const li=document.createElement('li');li.textContent=text;el.append(li);return li}
async function refresh(){
 const [reports,domains,audit]=await Promise.all(['reports','domains','audit'].map(x=>api('mod/'+x,undefined,true)));
 for(const id of ['reports','domains','audit'])$(id).replaceChildren();
 for(const row of reports.items){
  const li=textRow($('reports'),row.slug+' · '+row.reason+' · '+row.count+' 次 · '+new Date(row.day*86400000).toISOString().slice(0,10)+' UTC · '+row.target);
  const use=document.createElement('button');use.textContent='填入审核后缀';use.addEventListener('click',()=>{$('modSlug').value=row.slug});li.append(use);
  const review=document.createElement('button');review.textContent='标记已审核（不封禁）';review.addEventListener('click',()=>run('modStatus',async()=>{await api('mod/review',{slug:row.slug,day:row.day,reason:row.reason},true);await refresh();$('modStatus').textContent='已标记审核'}));li.append(review);
 }
 for(const row of domains.items)textRow($('domains'),row.domain+' · '+(row.blocked?'封禁中':'已解除'));
 for(const row of audit.items)textRow($('audit'),new Date(row.at).toISOString()+' · '+row.action+' · '+row.subject);
 $('modStatus').textContent='已刷新';
}
$('report').addEventListener('click',()=>run('reportStatus',async()=>{const slug=ownSlug($('reportSlug').value,location.origin);await api('report',{slug,reason:$('reason').value,...await challenge.take()},false);$('reportStatus').textContent='举报请求已受理；不代表目标已确认恶意或存在。'}));
$('refresh').addEventListener('click',()=>run('modStatus',refresh));
$('clear').addEventListener('click',()=>{clear();$('modStatus').textContent='已清除'});
$('token').addEventListener('change',()=>{for(const id of ['reports','domains','audit'])$(id).replaceChildren();resetOwner()});
for(const [id,blocked] of [['block',true],['unblock',false]])$(id).addEventListener('click',()=>run('modStatus',async()=>{const slug=ownSlug($('modSlug').value,location.origin);if(!confirm((blocked?'封禁':'解除审核封禁')+'：'+slug+'？'))return;await api('mod/link',{slug,blocked},true);await refresh()}));
for(const [id,blocked] of [['domainBlock',true],['domainUnblock',false]])$(id).addEventListener('click',()=>run('modStatus',async()=>{const domain=$('domain').value.trim();if(!confirm((blocked?'封禁域名及子域名':'解除域名规则')+'：'+domain+'？'))return;await api('mod/domain',{domain,blocked},true);await refresh()}));

$('ownerSlug').addEventListener('input',resetOwner);
function showPolicy(p){$('dailyLimit').value=p.dailyLimit;$('totalLimit').value=p.totalLimit;$('ownerBlocked').checked=p.blocked;$('ownerStatus').textContent='账户策略：'+(p.blocked?'已封禁':'正常')+' · 每日 '+p.dailyLimit+' · 累计 '+p.totalLimit}
$('ownerRead').addEventListener('click',()=>run('ownerStatus',async()=>{resetOwner();const slug=ownSlug($('ownerSlug').value,location.origin);const result=await api('mod/owner-policy',{slug,action:'read'},true);if(ownSlug($('ownerSlug').value,location.origin)!==slug)throw Error('短链已更改，请重新加载');loadedOwner=slug;showPolicy(result.policy)}));
$('ownerSave').addEventListener('click',()=>run('ownerStatus',async()=>{const slug=ownSlug($('ownerSlug').value,location.origin);if(slug!==loadedOwner)throw Error('请重新加载账户策略');const dailyLimit=Number($('dailyLimit').value),totalLimit=Number($('totalLimit').value),blocked=$('ownerBlocked').checked;if(!confirm('确认修改该短链所属成员的账户策略？'))return;const result=await api('mod/owner-policy',{slug,action:'update',blocked,dailyLimit,totalLimit},true);showPolicy(result.policy);await refresh()}));
