// Keep only one short-lived token in memory, bound to this popup and action.
export function makeShortChallenge(action,notice){
 if(!['short_create','short_report'].includes(action))throw Error('无效用途');
 let popup=null,token=null,expires=0,required=null;
 const clear=()=>{token=null;expires=0;if(popup&&!popup.closed)popup.close();popup=null};
 async function config(){
  const r=await fetch('/api/short-links/challenge',{credentials:'omit',cache:'no-store',redirect:'error'});
  const v=await r.json();if(!r.ok||!v.ok||typeof v.enabled!=='boolean')throw Error(v.error||'安全验证配置不可用');
  required=v.enabled;return required;
 }
 window.addEventListener('message',e=>{
  const v=e.data;if(e.origin!==location.origin||!popup||e.source!==popup||v?.type!=='ruoshui-short-challenge'||v.action!==action||typeof v.token!=='string'||!v.token.length||v.token.length>2048)return;
  token=v.token;expires=Date.now()+240000;popup=null;notice('验证完成，请在4分钟内提交；每次验证仅用于一次操作。');
 });
 function open(){
  clear();popup=window.open('/short-link-challenge.html#'+action,'_blank','popup,width=480,height=540');
  if(!popup)notice('验证窗口被浏览器阻止，请允许本站弹窗后重试。');
  else notice('请在新窗口完成人机验证。');
 }
 async function take(){
  if(!await config())return {};
  if(!token||Date.now()>=expires){clear();throw Error('请先点击人机验证并完成验证');}
  const value=token;clear();notice('本次验证已使用，如需再次操作请重新验证。');return {challengeToken:value};
 }
 return {open,take,config,clear};
}
