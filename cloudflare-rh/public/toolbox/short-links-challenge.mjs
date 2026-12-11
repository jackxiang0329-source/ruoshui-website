// Isolate the verification window from the opener DOM, including administrator credentials.
export function makeShortChallenge(action,notice){
 if(!['short_create','short_report'].includes(action))throw Error('无效用途');
 let channel=null,token=null,expires=0;
 const clear=()=>{token=null;expires=0;channel?.close();channel=null};
 async function config(){
  const r=await fetch('/api/short-links/challenge',{credentials:'omit',cache:'no-store',redirect:'error'});
  const v=await r.json();if(!r.ok||!v.ok||typeof v.enabled!=='boolean')throw Error(v.error||'安全验证配置不可用');
  return v.enabled;
 }
 function open(){
  clear();
  if(typeof BroadcastChannel!=='function'){notice('浏览器不支持安全验证窗口通信，请使用新版浏览器。');return}
  const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  channel=new BroadcastChannel('ruoshui-short-'+nonce);
  channel.onmessage=e=>{
   const v=e.data;if(v?.type!=='ruoshui-short-challenge'||v.action!==action||typeof v.token!=='string'||!v.token.length||v.token.length>2048)return;
   token=v.token;expires=Date.now()+240000;channel?.close();channel=null;notice('验证完成，请在4分钟内提交；每次验证仅用于一次操作。');
  };
  window.open('/short-link-challenge.html#'+action+':'+nonce,'_blank','noopener,noreferrer,popup,width=480,height=540');
  notice('请在新窗口完成验证。如未打开，请允许本站弹窗后重试。');
 }
 async function take(){
  if(!await config()){clear();return {}}
  if(!token||Date.now()>=expires){clear();throw Error('请先点击人机验证并完成验证');}
  const value=token;clear();notice('本次验证已使用，如需再次操作请重新验证。');return {challengeToken:value};
 }
 return {open,take,config,clear};
}
