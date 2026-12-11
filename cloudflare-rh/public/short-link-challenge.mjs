const status=t=>{document.getElementById('status').textContent=t};
const [action,nonce]=location.hash.slice(1).split(':');
let channel=null;
document.getElementById('close').addEventListener('click',()=>window.close());
async function start(){
 if(!['short_create','short_report'].includes(action)||!(/^[a-f0-9]{32}$/).test(nonce||'')||typeof BroadcastChannel!=='function')throw Error('请从本站短链接工具打开验证窗口');
 channel=new BroadcastChannel('ruoshui-short-'+nonce);
 const response=await fetch('/api/short-links/challenge',{credentials:'omit',cache:'no-store',redirect:'error'});
 const config=await response.json();
 if(!response.ok||!config.ok||!config.enabled||typeof config.sitekey!=='string'||!/^[A-Za-z0-9_-]{10,100}$/.test(config.sitekey))throw Error('人机验证未启用或暂不可用');
 await new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=resolve;script.onerror=()=>reject(Error('验证组件加载失败'));document.head.append(script);
 });
 if(!window.turnstile?.ready)throw Error('验证组件不可用');
 window.turnstile.ready(()=>{
  try{window.turnstile.render('#widget',{sitekey:config.sitekey,action,size:'flexible',callback:token=>{
   if(typeof token!=='string'||token.length<1||token.length>2048)return;
   channel.postMessage({type:'ruoshui-short-challenge',action,token});channel.close();status('验证成功，正在返回工具页面。');window.close();
  },'error-callback':()=>{status('验证失败，请关闭窗口重试');return true},'expired-callback':()=>status('验证过期，请重试')});status('请完成验证。')}catch(e){status('验证组件不可用')}
 });
}
start().catch(e=>{channel?.close();status(String(e.message||e))});
