// Fixed Cloudflare endpoint; never send the destination URL or account identity.
const ENDPOINT='https://challenges.cloudflare.com/turnstile/v0/siteverify';
const ACTIONS=new Set(['short_create','short_report']);
export function turnstileConfig(env){
 const enabled=env.RUOSHUI_SHORT_LINK_TURNSTILE;
 if(enabled===undefined||enabled==='0')return {enabled:false,ready:true};
 const sitekey=env.SHORT_LINK_TURNSTILE_SITE_KEY,secret=env.SHORT_LINK_TURNSTILE_SECRET;
 return {enabled:true,ready:enabled==='1'&&typeof sitekey==='string'&&/^[A-Za-z0-9_-]{10,100}$/.test(sitekey)&&typeof secret==='string'&&secret.length>=10&&secret.length<=512,sitekey};
}
export async function verifyShortChallenge(request,env,token,action,fetcher=fetch){
 const cfg=turnstileConfig(env);
 if(!cfg.enabled)return 200;
 if(!cfg.ready||!ACTIONS.has(action))return 503;
 if(typeof token!=='string'||!token.length||token.length>2048||/[\x00-\x20\x7f]/.test(token))return 400;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 try{
  const res=await fetcher(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:env.SHORT_LINK_TURNSTILE_SECRET,response:token}),redirect:'error',signal:controller.signal});
  if(!res.ok)return 503;
  const data=await res.json();
  if(data?.success!==true)return 403;
  if(data.hostname!==new URL(request.url).hostname||data.action!==action)return 403;
  return 200;
 }catch{return 503}finally{clearTimeout(timer)}
}
export function challengeFailure(status,fail){return fail(status,status===503?'人机验证服务暂不可用':status===400?'请先完成人机验证':'人机验证失败或已使用，请重新验证')}

// Siteverify is one-use; independently claim a successful token once in shared D1.
// Never persist raw tokens. Cleanup is bounded and only occurs after successful verification.
export async function consumeShortChallenge(request,env,token,action,now=Date.now(),fetcher=fetch){
 const result=await verifyShortChallenge(request,env,token,action,fetcher);
 if(result!==200||!turnstileConfig(env).enabled)return result;
 const db=env.SHORT_LINK_DB;if(!db?.prepare)return 503;
 try{
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  await db.prepare('DELETE FROM short_link_challenge_replay WHERE digest IN (SELECT digest FROM short_link_challenge_replay WHERE expires_at<=? ORDER BY expires_at LIMIT 100)').bind(now).run();
  const claim=await db.prepare('INSERT OR IGNORE INTO short_link_challenge_replay(digest,expires_at) VALUES(?,?) RETURNING digest').bind(digest,now+600000).first();
  return claim?200:403;
 }catch{return 503}
}
