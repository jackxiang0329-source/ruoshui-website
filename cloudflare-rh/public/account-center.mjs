// Same-origin session management only. Never reads or stores authentication credentials.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function sessionView(status,data,now=Date.now()){
 if(status===401)return {message:'当前未登录或会话已失效。'};
 if(status===404)return {message:'账号服务尚未开放，本机工具仍可正常使用。'};
 if(status===429)return {message:'请求过于频繁，请稍后手动重试。'};
 if(status!==200)return {message:'账号服务暂不可用。'};
 const a=data?.account;
 if(data?.ok!==true||!a||typeof a.id!=='string'||!ID.test(a.id)||!['member','operator'].includes(a.role)||!Number.isSafeInteger(a.expiresAt)||a.expiresAt<=now||a.expiresAt-now>604800000)return {message:'会话响应无效，请重新检查。'};
 return {message:'当前会话有效。',role:a.role==='member'?'普通用户':'运营人员',expiresAt:a.expiresAt};
}
export function mountAccountCenter(doc,{request=fetch,confirmAll=()=>window.confirm('退出所有设备的账号会话？本机资料不会删除。'),now=Date.now}={}){
 const by=id=>doc.getElementById(id),status=by('accountStatus'),details=by('accountDetails'),role=by('accountRole'),expiry=by('accountExpiry'),refresh=by('accountRefresh'),logout=by('accountLogout'),all=by('accountLogoutAll');
 let active=null,valid=false,seq=0;
 function render(view,busy=false){valid=!busy&&Number.isSafeInteger(view.expiresAt);status.textContent=view.message;details.hidden=!valid;role.textContent=valid?view.role:'';expiry.textContent=valid?new Date(view.expiresAt).toLocaleString('zh-CN'):'';refresh.disabled=busy;logout.disabled=all.disabled=!valid;}
 async function run(action){
  if(active||action!=='session'&&!valid)return;
  if(action==='logout-all'&&!confirmAll())return;
  const serial=++seq,controller=new AbortController();active=controller;
  render({message:action==='session'?'正在检查会话…':'正在退出…'},true);
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
   const res=await request('/api/account/'+action,{method:action==='session'?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal,headers:{Accept:'application/json'}});
   if(serial!==seq||controller.signal.aborted)return;
   let view;
   if(res.status===200){const data=await res.json();view=action==='session'?sessionView(res.status,data,now()):{message:data?.ok===true?'已退出。':'退出结果无法确认，请重新检查。'};}
   else view=action==='session'||res.status===401?sessionView(res.status,null,now()):{message:'退出未确认，请重新检查会话。'};
   if(serial===seq&&!controller.signal.aborted)render(view);
  }catch{if(serial===seq)render({message:action==='session'?'无法检查会话，请手动重试。':'退出未确认，请重新检查会话。'});}
  finally{clearTimeout(timer);if(serial===seq){active=null;if(controller.signal.aborted)render({message:'请求超时，结果未确认，请重新检查。'});}}
 }
 refresh.addEventListener('click',()=>run('session'));logout.addEventListener('click',()=>run('logout'));all.addEventListener('click',()=>run('logout-all'));
 return {check:()=>run('session'),reset(){seq++;active?.abort();active=null;render({message:'请重新检查会话。'});}};
}
if(typeof document!=='undefined'){
 const center=mountAccountCenter(document);window.addEventListener('pagehide',()=>center.reset());window.addEventListener('pageshow',event=>{if(event.persisted)center.reset();});
}
