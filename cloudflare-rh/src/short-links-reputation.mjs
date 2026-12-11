// Optional creation-time Google Web Risk lookup. No arbitrary upstream URL, no target fetch.
const ENDPOINT='https://webrisk.googleapis.com/v1/uris:search';
const TYPES=['MALWARE','SOCIAL_ENGINEERING','UNWANTED_SOFTWARE'];
export function reputationConfig(env){
 const mode=env.RUOSHUI_SHORT_LINK_REPUTATION;
 if(mode===undefined||mode==='0')return {enabled:false,ready:true};
 const key=env.SHORT_LINK_WEB_RISK_KEY;
 const raw=env.SHORT_LINK_REPUTATION_DAILY_LIMIT??'500',limit=Number(raw);
 return {enabled:true,ready:mode==='1'&&typeof key==='string'&&/^[A-Za-z0-9_-]{20,256}$/.test(key)&&/^[1-9][0-9]{0,3}$/.test(String(raw))&&Number.isSafeInteger(limit)&&limit<=1000,limit};
}
export async function checkReputation(target,consent,env,now=Date.now(),fetcher=fetch){
 const cfg=reputationConfig(env);
 if(!cfg.enabled)return {status:200,checked:false};
 if(!cfg.ready||!env.SHORT_LINK_DB?.prepare)return {status:503};
 // URL may contain sensitive data. No lookup without explicit opt-in for this request.
 if(consent!==true)return {status:400};
 let uri;try{
  const u=new URL(target);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.href.length>4096)return {status:400};
  // Fragments are client-only and can carry secrets. Do not silently claim full-fragment checks.
  u.hash='';uri=u.href;
 }catch{return {status:400}}
 try{
  const day=Math.floor(now/86400000);
  const claim=await env.SHORT_LINK_DB.prepare('INSERT INTO short_link_reputation_budget(day,used) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<? RETURNING used').bind(day,cfg.limit).first();
  if(!claim)return {status:429};
 }catch{return {status:503}}
 const url=new URL(ENDPOINT);
 for(const type of TYPES)url.searchParams.append('threatTypes',type);
 url.searchParams.set('uri',uri);
 // Official REST key parameter. Never log the request URL or return it to the browser.
 url.searchParams.set('key',env.SHORT_LINK_WEB_RISK_KEY);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 try{
  const res=await fetcher(url.toString(),{method:'GET',redirect:'error',signal:controller.signal,headers:{Accept:'application/json'}});
  if(!res.ok)return {status:503};
  const data=await res.json();
  if(!data||typeof data!=='object'||Array.isArray(data))return {status:503};
  if(Object.keys(data).length===0)return {status:200,checked:true};
  if(Array.isArray(data.threat?.threatTypes)&&data.threat.threatTypes.length>0)return {status:403};
  return {status:503};
 }catch{return {status:503}}finally{clearTimeout(timer)}
}
export function reputationFailure(status,fail){return fail(status,status===400?'请明确同意公开网址信誉查询后提交':status===403?'目标网址命中第三方威胁列表':status===429?'今日网址信誉查询额度已用完':'网址信誉服务暂不可用')}
