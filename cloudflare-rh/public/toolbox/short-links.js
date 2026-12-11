const $=id=>document.getElementById(id);
let busy=false;
const status=t=>{$('status').textContent=t};
async function api(action,data){
 const token=$('token').value;
 if(!token)throw Error('请输入短链接专用管理员令牌');
 const res=await fetch('/api/short-links/'+action,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),credentials:'omit',cache:'no-store',redirect:'error'});
 let out;try{out=await res.json()}catch{throw Error('短链接服务尚未部署或返回异常')}
 if(!res.ok||!out.ok)throw Error(out.error||'请求失败');return out;
}
async function run(fn){if(busy)return;busy=true;for(const id of ['submit','refresh'])$(id).disabled=true;try{await fn()}catch(e){status(String(e.message||e))}finally{busy=false;for(const id of ['submit','refresh'])$(id).disabled=false}}
async function refresh(){
 const out=await api('list'),list=$('list');list.replaceChildren();
 for(const item of out.items){
  const li=document.createElement('li'),text=document.createElement('div');
  const url=location.origin+'/s/'+item.slug;
  text.textContent=url+' · '+item.target+' · 访问 '+item.visits+(item.max_visits?' / '+item.max_visits:'')+(item.revoked_at!==null?' · 已停用':item.expires_at&&item.expires_at<=Date.now()?' · 已过期':'');li.append(text);
  const copy=document.createElement('button');copy.type='button';copy.textContent='复制';copy.addEventListener('click',()=>run(async()=>{await navigator.clipboard.writeText(url);status('已复制')}));li.append(copy);
  if(item.revoked_at===null){const stop=document.createElement('button');stop.type='button';stop.textContent='停用';stop.addEventListener('click',()=>{if(confirm('停用此短链？原后缀不会重新分配。'))run(async()=>{await api('revoke',{slug:item.slug});await refresh();status('已停用')})});li.append(stop)}
  list.append(li);
 }
 if(!out.items.length)status('暂无链接');
}
$('create').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
 $('result').hidden=true;
 const out=await api('create',{target:$('target').value.trim(),slug:$('slug').value.trim(),days:Number($('days').value),maxVisits:$('max').value?Number($('max').value):null});
 $('short').value=out.shortUrl;$('result').hidden=false;status('短链接生成成功');
})});
$('refresh').addEventListener('click',()=>run(async()=>{await refresh();if($('list').children.length)status('已刷新')}));
$('copy').addEventListener('click',()=>run(async()=>{await navigator.clipboard.writeText($('short').value);status('已复制')}));
