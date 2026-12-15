import {consumeShortChallenge,challengeFailure} from './short-links-turnstile.mjs';
// Independent moderation privilege; no account or legacy-admin credential grants it.
const SLUG=/^[A-Za-z0-9_-]{3,40}$/;
const REASONS=new Set(['phishing','malware','spam','other']);
export const DOMAIN_MATCH="blocked=1 AND (domain=? OR substr(?,-length(domain)-1)='.'||domain)";
export function normalizeDomain(input){
 if(typeof input!=='string'||input.length>253||!/^[A-Za-z0-9.-]+$/.test(input))throw Error('域名格式错误');
 const s=input.toLowerCase().replace(/\.$/,'');
 if(!s.includes('.')||/^[0-9.]+$/.test(s)||s.split('.').some(x=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)))throw Error('域名格式错误');
 return s;
}
export const hostOf=target=>new URL(target).hostname.toLowerCase().replace(/\.$/,'');
export async function domainBlocked(db,host){
 return !!await db.prepare('SELECT domain FROM short_link_domain_rules WHERE '+DOMAIN_MATCH+' LIMIT 1').bind(host,host).first();
}
async function authorized(request,env){
 const token=env.SHORT_LINK_MODERATOR_TOKEN,auth=request.headers.get('Authorization')||'';
 if(typeof token!=='string'||token.length<32||token.length>256||token===env.SHORT_LINK_ADMIN_TOKEN||auth.length>270)return false;
 const enc=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(auth))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+token)));
 let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;
}
async function reportLimit(request,env){
 const ip=request.headers.get('CF-Connecting-IP')||'',limiter=env.SHORT_LINK_REPORT_LIMITER;
 if(!/^[0-9a-f:.]{3,64}$/i.test(ip)||typeof limiter?.limit!=='function')return 503;
 let timer;try{
  const res=await Promise.race([limiter.limit({key:'short-report:'+ip}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),2000)})]);
  return res?.success===true?200:res?.success===false?429:503;
 }catch{return 503}finally{clearTimeout(timer)}
}
export async function moderation(request,env,now,{json,fail,body}){
 const u=new URL(request.url),p=u.pathname,db=env.SHORT_LINK_DB;
 if(env.RUOSHUI_SHORT_LINK_MODERATION!=='1')return fail(404,'短链审核服务尚未启用');
 if(u.search)return fail(400,'不接受查询参数');
 if(request.method==='POST'&&request.headers.get('Origin')!==u.origin)return fail(403,'需要同源请求');
 if(p==='/api/short-links/report'){
  if(request.method!=='POST')return fail(405,'请求方法不允许');
  if(request.headers.has('Authorization'))return fail(400,'举报无需管理员凭据');
  const gate=await reportLimit(request,env);if(gate!==200)return fail(gate,gate===429?'举报过于频繁':'举报限流不可用');
  let x;try{x=await body(request)}catch{return fail(400,'举报格式错误')}
  if(typeof x.slug!=='string'||!SLUG.test(x.slug)||!REASONS.has(x.reason)||Object.keys(x).some(k=>!['slug','reason','challengeToken'].includes(k)))return fail(400,'举报后缀或类别无效');
  const challenge=await consumeShortChallenge(request,env,x.challengeToken,'short_report',now);
  if(challenge!==200)return challengeFailure(challenge,fail);
  // No account ID, IP, or arbitrary user text persisted; identical response for missing slug.
  await db.prepare("INSERT INTO short_link_reports(slug,day,reason) SELECT slug,?,? FROM short_links WHERE slug=? ON CONFLICT(slug,day,reason) DO UPDATE SET count=min(count+1,1000),reviewed_at=NULL WHERE count<1000").bind(Math.floor(now/86400000),x.reason,x.slug).run();
  return json(202,{ok:true});
 }
 if(!await authorized(request,env))return fail(401,'需要独立审核令牌');
 if(p==='/api/short-links/mod/reports'&&request.method==='GET'){
  const rows=await db.prepare('SELECT r.slug,r.day,r.reason,r.count,l.target,l.blocked_at,l.revoked_at FROM short_link_reports r JOIN short_links l ON l.slug=r.slug WHERE r.reviewed_at IS NULL ORDER BY r.day DESC,r.count DESC,r.slug LIMIT 200').bind().all();
  return json(200,{ok:true,items:rows.results||[]});
 }
 if(p==='/api/short-links/mod/domains'&&request.method==='GET'){
  const rows=await db.prepare('SELECT domain,blocked,updated_at FROM short_link_domain_rules ORDER BY updated_at DESC,domain LIMIT 500').bind().all();
  return json(200,{ok:true,items:rows.results||[]});
 }
 if(p==='/api/short-links/mod/audit'&&request.method==='GET'){
  const rows=await db.prepare('SELECT id,action,subject,at FROM short_link_moderation_audit ORDER BY id DESC LIMIT 200').bind().all();
  return json(200,{ok:true,items:rows.results||[]});
 }
 if(request.method!=='POST')return fail(405,'请求方法不允许');
 let x;try{x=await body(request)}catch{return fail(400,'请求格式错误')}
 if(p==='/api/short-links/mod/owner-policy'){
  if(typeof x.slug!=='string'||!SLUG.test(x.slug)||!['read','update'].includes(x.action))return fail(400,'账户策略参数错误');
  const row=await db.prepare('SELECT owner_id FROM short_links WHERE slug=? AND owner_id IS NOT NULL').bind(x.slug).first();
  if(!row)return fail(404,'未找到成员短链');
  if(x.action==='read'){
   if(Object.keys(x).some(k=>!['slug','action'].includes(k)))return fail(400,'查询参数错误');
   const policy=await db.prepare('SELECT blocked,daily_limit,total_limit FROM short_link_owner_policy WHERE owner_id=?').bind(row.owner_id).first()||{blocked:0,daily_limit:20,total_limit:1000};
   return json(200,{ok:true,policy:{blocked:!!policy.blocked,dailyLimit:policy.daily_limit,totalLimit:policy.total_limit}});
  }
  if(Object.keys(x).some(k=>!['slug','action','blocked','dailyLimit','totalLimit'].includes(k))||typeof x.blocked!=='boolean'||!Number.isInteger(x.dailyLimit)||x.dailyLimit<1||x.dailyLimit>200||!Number.isInteger(x.totalLimit)||x.totalLimit<x.dailyLimit||x.totalLimit>10000)return fail(400,'额度或账户封禁参数无效');
  await db.prepare('INSERT INTO short_link_owner_policy(owner_id,blocked,daily_limit,total_limit,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET blocked=excluded.blocked,daily_limit=excluded.daily_limit,total_limit=excluded.total_limit,updated_at=excluded.updated_at').bind(row.owner_id,x.blocked?1:0,x.dailyLimit,x.totalLimit,now).run();
  return json(200,{ok:true,policy:{blocked:x.blocked,dailyLimit:x.dailyLimit,totalLimit:x.totalLimit}});
 }
 if(p==='/api/short-links/mod/link'){
  if(typeof x.slug!=='string'||!SLUG.test(x.slug)||typeof x.blocked!=='boolean')return fail(400,'短链审核参数错误');
  const row=await db.prepare('UPDATE short_links SET blocked_at=? WHERE slug=? AND (blocked_at IS NULL)=? RETURNING slug').bind(x.blocked?now:null,x.slug,x.blocked?1:0).first();
  return row?json(200,{ok:true}):fail(409,'短链不存在或状态未变更');
 }
 if(p==='/api/short-links/mod/domain'){
  let domain;try{domain=normalizeDomain(x.domain)}catch{return fail(400,'域名格式错误')}
  if(typeof x.blocked!=='boolean')return fail(400,'域名审核参数错误');
  const row=x.blocked?await db.prepare('INSERT INTO short_link_domain_rules(domain,blocked,updated_at) VALUES(?,1,?) ON CONFLICT(domain) DO UPDATE SET blocked=1,updated_at=excluded.updated_at WHERE blocked=0 RETURNING domain').bind(domain,now).first():await db.prepare('UPDATE short_link_domain_rules SET blocked=0,updated_at=? WHERE domain=? AND blocked=1 RETURNING domain').bind(now,domain).first();
  return row?json(200,{ok:true}):fail(409,'域名规则不存在或状态未变更');
 }
 if(p==='/api/short-links/mod/review'){
  if(typeof x.slug!=='string'||!SLUG.test(x.slug)||!Number.isSafeInteger(x.day)||x.day<0||x.day>Math.floor(now/86400000)||!REASONS.has(x.reason))return fail(400,'举报审核参数错误');
  const row=await db.prepare('UPDATE short_link_reports SET reviewed_at=? WHERE slug=? AND day=? AND reason=? AND reviewed_at IS NULL RETURNING slug').bind(now,x.slug,x.day,x.reason).first();
  return row?json(200,{ok:true}):fail(409,'举报不存在或已审核');
 }
 return fail(404,'审核接口不存在');
}
