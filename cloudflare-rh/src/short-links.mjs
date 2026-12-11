// MIT — native implementation; no third-party shortener code.
import {authenticateAccount} from './account-core.mjs';
import {accountSessionAuthorization} from './account-session-api.mjs';
import {moderation,domainBlocked,hostOf,DOMAIN_MATCH} from './short-links-moderation.mjs';
import {turnstileConfig,consumeShortChallenge,challengeFailure} from './short-links-turnstile.mjs';
import {reputationConfig,checkReputation,reputationFailure} from './short-links-reputation.mjs';
const DOMAIN_GUARD='NOT EXISTS(SELECT 1 FROM short_link_domain_rules WHERE '+DOMAIN_MATCH+')';
// Stored targets are canonical HTTP(S) URLs, with an explicit slash after the hostname.
const HOST_SQL="lower(rtrim(substr(substr(short_links.target,instr(short_links.target,'://')+3),1,instr(substr(short_links.target,instr(short_links.target,'://')+3),'/')-1),'.'))";
const DOMAIN_STATUS='EXISTS(SELECT 1 FROM short_link_domain_rules WHERE '+DOMAIN_MATCH.replaceAll('?',HOST_SQL)+')';
const MEMBER_DAILY_LIMIT=20,MEMBER_TOTAL_LIMIT=1000;
const OWNER_BLOCKED='EXISTS(SELECT 1 FROM short_link_owner_policy p WHERE p.owner_id=short_links.owner_id AND p.blocked=1)';
const POLICY_GUARD='NOT EXISTS(SELECT 1 FROM short_link_owner_policy WHERE owner_id=? AND blocked=1)';
async function ownerPolicy(db,owner){return await db.prepare('SELECT blocked,daily_limit,total_limit FROM short_link_owner_policy WHERE owner_id=?').bind(owner).first()||{blocked:0,daily_limit:MEMBER_DAILY_LIMIT,total_limit:MEMBER_TOTAL_LIMIT};}
const SLUG=/^[A-Za-z0-9_-]{3,40}$/;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const fail=(status,error)=>json(status,{ok:false,error});
export function targetUrl(value,origin){
 if(typeof value!=='string'||value.length>4096||/[\x00-\x20\x7f\\]/.test(value)||!/^https?:\/\//i.test(value))throw Error('仅支持完整 HTTP 或 HTTPS 网址');
 const u=new URL(value),h=u.hostname.toLowerCase().replace(/\.$/,'');
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!h.includes('.')||/^[0-9.]+$/.test(h)||h.includes(':')||/(^|\.)(localhost|local|internal|test|invalid|onion|home|lan)$/.test(h)||u.port)throw Error('目标须为公开域名，不支持凭据、IP 地址或非默认端口');
 if(h===new URL(origin).hostname.toLowerCase().replace(/\.$/,'')&&(/^\/(?:s|api)(?:\/|$)/.test(u.pathname)||/%(?:2f|5c|2e)/i.test(u.pathname)))throw Error('禁止指向本站短链或接口');
 return u.href;
}
function randomSlug(){return Array.from(crypto.getRandomValues(new Uint8Array(9)),x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[x&63]).join('')}
async function authorized(request,env){
 const token=env.SHORT_LINK_ADMIN_TOKEN,auth=request.headers.get('Authorization')||'';
 if(typeof token!=='string'||token.length<32||token.length>256||auth.length>270)return false;
 const a=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('Bearer '+token)));
 let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;
}
async function body(request){
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('需要 JSON 请求');
 const reader=request.body?.getReader();if(!reader)throw Error('缺少请求体');
 let size=0,s='';const dec=new TextDecoder('utf-8',{fatal:true});
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();throw Error('请求体过大')}s+=dec.decode(value,{stream:true})}
 const x=JSON.parse(s+dec.decode());if(!x||typeof x!=='object'||Array.isArray(x))throw Error('请求格式无效');return x;
}

const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
async function passwordDigest(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(salt.match(/../g),x=>parseInt(x,16)),iterations:100000},key,256);
 return hex(new Uint8Array(bits));
}
function equalDigest(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=128&&!/[\x00-\x1f\x7f]/.test(p);
function passwordPage(slug,status=200){
 return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>弱水短链接 · 密码验证</title><body><main><h1>此短链接受到密码保护</h1><p>请输入分享者提供的访问密码。</p>'+(status===401?'<p role="alert">验证失败，请检查密码。</p>':'')+'<form method="post" action="/s/'+slug+'"><label>访问密码 <input type="password" name="password" required minlength="8" maxlength="128" autocomplete="off"></label><button type="submit">继续访问</button></form><p>弱水百宝箱 · 请勿输入自己的账号密码。</p></main></body></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
async function passwordAttempt(request,env){
 const ip=request.headers.get('CF-Connecting-IP')||'',limiter=env.SHORT_LINK_PASSWORD_LIMITER;
 if(!/^[0-9a-f:.]{3,64}$/i.test(ip)||typeof limiter?.limit!=='function')return 503;
 let timer;try{const result=await Promise.race([limiter.limit({key:'short-password:'+ip}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),2000)})]);return result?.success===true?200:result?.success===false?429:503}catch{return 503}finally{clearTimeout(timer)}
}
async function passwordBody(request){
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('Content-Type')||''))throw Error('format');
 const reader=request.body?.getReader();if(!reader)throw Error('body');
 let total=0,s='';const dec=new TextDecoder('utf-8',{fatal:true});
 while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>2048){await reader.cancel();throw Error('size')}s+=dec.decode(value,{stream:true})}
 const params=new URLSearchParams(s+dec.decode()),values=params.getAll('password');if(values.length!==1||[...params.keys()].some(k=>k!=='password')||!validPassword(values[0]))throw Error('password');return values[0];
}

export async function shortLinks(request,env,now=Date.now()){
 const u=new URL(request.url),p=u.pathname,db=env.SHORT_LINK_DB;
 if(env.RUOSHUI_SHORT_LINKS!=='1')return fail(404,'短链接服务尚未启用');
 if(!db?.prepare)return fail(503,'短链接数据库尚未绑定');
 if(u.protocol!=='https:')return fail(403,'仅支持 HTTPS 服务入口');
 try{
  if(p.startsWith('/s/')){
   if(!['GET','HEAD','POST'].includes(request.method))return fail(405,'请求方法不允许');
   const slug=p.slice(3);if(!SLUG.test(slug))return fail(404,'短链接不存在');
   const condition='slug=? AND NOT '+OWNER_BLOCKED+' AND blocked_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?) AND (max_visits IS NULL OR visits<max_visits)';
   const row=await db.prepare('SELECT target,password_salt,password_hash FROM short_links WHERE '+condition).bind(slug,now).first();
   if(!row)return fail(404,'短链接不存在、已停用或已到期');
   let target;try{target=targetUrl(row.target,u.origin)}catch{return fail(410,'目标地址已失效')}
   const host=hostOf(target);
   if(await domainBlocked(db,host))return fail(404,'短链接不可用');
   if(row.password_hash!==null||row.password_salt!==null){
    if(!/^[0-9a-f]{64}$/.test(row.password_hash||'')||!/^[0-9a-f]{32}$/.test(row.password_salt||''))return fail(503,'密码配置异常');
    if(request.method==='HEAD')return new Response(null,{status:200,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
    if(request.method==='GET')return passwordPage(slug);
    if(request.headers.get('Origin')!==u.origin||!['same-origin',null].includes(request.headers.get('Sec-Fetch-Site')))return fail(403,'禁止跨站验证');
    const limited=await passwordAttempt(request,env);if(limited!==200)return fail(limited,limited===429?'验证过于频繁':'验证限流不可用');
    let password;try{password=await passwordBody(request)}catch{return passwordPage(slug,401)}
    if(!equalDigest(await passwordDigest(password,row.password_salt),row.password_hash))return passwordPage(slug,401);
   }else{
    if(request.method==='POST')return fail(405,'请求方法不允许');
    if(request.method==='HEAD')return new Response(null,{status:302,headers:{...headers,Location:target}});
   }
   const changed=await db.prepare('UPDATE short_links SET visits=visits+1,last_visit_day=? WHERE '+condition+' AND password_hash IS ? AND password_salt IS ? AND target=? AND '+DOMAIN_GUARD+' RETURNING slug').bind(Math.floor(now/86400000),slug,now,row.password_hash,row.password_salt,row.target,host,host).first();
   if(!changed)return fail(404,'短链接已不可用');
   return new Response(null,{status:request.method==='POST'?303:302,headers:{...headers,Location:target}});
  }
  if(env.RUOSHUI_API_GATE!=='1')return fail(503,'创建与管理需要启用站点 API 安全网关');
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  if((origin&&origin!==u.origin)||(site&&!['same-origin','none'].includes(site)))return fail(403,'禁止跨站管理请求');
  if(p==='/api/short-links/challenge'&&request.method==='GET'){
   if(u.search)return fail(400,'不接受查询参数');
   const cfg=turnstileConfig(env);if(!cfg.ready)return fail(503,'人机验证配置不可用');
   const reputation=reputationConfig(env);if(!reputation.ready)return fail(503,'网址信誉查询配置不可用');
   return json(200,{ok:true,enabled:cfg.enabled,...(cfg.enabled?{sitekey:cfg.sitekey}:{}),reputationEnabled:reputation.enabled});
  }
  if(p==='/api/short-links/report'||p.startsWith('/api/short-links/mod/'))return await moderation(request,env,now,{json,fail,body});
  let owner=null;
  if(request.headers.has('Authorization')){
   if(!await authorized(request,env))return fail(401,'管理员令牌无效');
  }else{
   const credential=accountSessionAuthorization(request);
   if(!credential)return fail(401,'请先登录弱水百宝箱');
   if(env.RUOSHUI_SHORT_LINK_MEMBERS!=='1')return fail(403,'普通用户短链接尚未开放');
   if(env.RUOSHUI_ACCOUNT_SESSION_API!=='1'||!env.ACCOUNT_DB?.prepare||typeof env.RUOSHUI_SENSITIVE_LIMITER?.limit!=='function')return fail(503,'统一账户服务不可用');
   if(request.method==='POST'&&origin!==u.origin)return fail(403,'需要同源账户请求');
   if(u.search)return fail(400,'不接受查询参数');
   const identity=await authenticateAccount(env.ACCOUNT_DB,credential,now);
   if(!identity)return fail(401,'请先登录弱水百宝箱');
   owner=identity.id;
  }
  const dayStart=Math.floor(now/86400000)*86400000;
  if(p==='/api/short-links/stats'&&request.method==='GET'){
   const policy=owner===null?null:await ownerPolicy(db,owner);
   const usage=owner===null?null:await db.prepare('SELECT count(*) AS total,coalesce(sum(created_at>=? AND created_at<?),0) AS daily FROM short_links WHERE owner_id=?').bind(dayStart,dayStart+86400000,owner).first();
   const row=await db.prepare('SELECT count(*) AS total,coalesce(sum(visits),0) AS visits,coalesce(sum(NOT '+DOMAIN_STATUS+' AND NOT '+OWNER_BLOCKED+' AND blocked_at IS NULL AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?) AND (max_visits IS NULL OR visits<max_visits)),0) AS active,coalesce(sum(password_hash IS NOT NULL),0) AS protected FROM short_links WHERE owner_id IS ?').bind(now,owner).first();
   const top=await db.prepare('SELECT slug,visits FROM short_links WHERE owner_id IS ? ORDER BY visits DESC,slug LIMIT 10').bind(owner).all();
   const today=Math.floor(now/86400000);
   const daily=owner===null?await db.prepare('SELECT day,visits FROM short_link_daily_visits WHERE day BETWEEN ? AND ? ORDER BY day').bind(today-29,today).all():await db.prepare('SELECT day,visits FROM short_link_owner_daily_visits WHERE owner_id=? AND day BETWEEN ? AND ? ORDER BY day').bind(owner,today-29,today).all();
   const map=new Map((daily.results||[]).map(x=>[x.day,x.visits]));
   const trend=Array.from({length:30},(_,i)=>{const day=today-29+i;return {date:new Date(day*86400000).toISOString().slice(0,10),visits:map.get(day)??null}});
   return json(200,{ok:true,summary:row,top:top.results||[],trend,trendTimezone:'UTC',scope:owner===null?'legacy-admin':'member',quota:policy?{blocked:!!policy.blocked,dailyLimit:policy.daily_limit,totalLimit:policy.total_limit,dailyUsed:usage.daily,totalUsed:usage.total}:null});
  }
  if(p==='/api/short-links/list'&&request.method==='GET'){
   const rows=await db.prepare('SELECT slug,target,created_at,expires_at,max_visits,visits,revoked_at,blocked_at,('+DOMAIN_STATUS+') AS domain_blocked,('+OWNER_BLOCKED+') AS owner_blocked,(password_hash IS NOT NULL) AS protected FROM short_links WHERE owner_id IS ? ORDER BY created_at DESC,slug LIMIT 200').bind(owner).all();
   return json(200,{ok:true,items:rows.results||[],limit:200});
  }
  if(p==='/api/short-links/resolve'&&request.method==='POST'){
   let x;try{x=await body(request)}catch{return fail(400,'JSON 请求无效或过大')}
   if(Object.hasOwn(x,'owner')||Object.hasOwn(x,'owner_id')||Object.hasOwn(x,'ownerId')||Object.hasOwn(x,'role'))return fail(400,'不允许客户端指定所有者或角色');
   const slug=x.slug;if(typeof slug!=='string'||!SLUG.test(slug))return fail(400,'短链标识无效');
   const row=await db.prepare('SELECT slug,target,created_at,expires_at,max_visits,visits,revoked_at,blocked_at,('+DOMAIN_STATUS+') AS domain_blocked,('+OWNER_BLOCKED+') AS owner_blocked,(password_hash IS NOT NULL) AS protected FROM short_links WHERE slug=? AND owner_id IS ?').bind(slug,owner).first();
   return row?json(200,{ok:true,item:row,active:!row.owner_blocked&&row.blocked_at===null&&!await domainBlocked(db,hostOf(row.target))&&row.revoked_at===null&&(row.expires_at===null||row.expires_at>now)&&(row.max_visits===null||row.visits<row.max_visits)}):fail(404,'短链接不存在');
  }
  if(request.method!=='POST')return fail(405,'请求方法不允许');
  if(!['/api/short-links/create','/api/short-links/revoke'].includes(p))return fail(404,'接口不存在');
  let x;try{x=await body(request)}catch{return fail(400,'JSON 请求无效或过大')}
  if(Object.hasOwn(x,'owner')||Object.hasOwn(x,'owner_id')||Object.hasOwn(x,'ownerId')||Object.hasOwn(x,'role'))return fail(400,'不允许客户端指定所有者或角色');
  if(p.endsWith('/revoke')){
   if(typeof x.slug!=='string'||!SLUG.test(x.slug))return fail(400,'短链标识无效');
   const row=await db.prepare('UPDATE short_links SET revoked_at=? WHERE slug=? AND owner_id IS ? AND revoked_at IS NULL RETURNING slug').bind(now,x.slug,owner).first();
   return row?json(200,{ok:true}):fail(404,'短链接不存在或已停用');
  }
  if(owner!==null&&(await ownerPolicy(db,owner)).blocked)return fail(403,'此账户的短链接创建已被限制');
  let target;try{target=targetUrl(x.target,u.origin)}catch{return fail(400,'目标须为有效的公开 HTTP(S) 域名网址，且不可指向本站短链或接口')}
  const host=hostOf(target);
  if(await domainBlocked(db,host))return fail(403,'目标域名已被封禁');
  const alias=x.slug??'',days=x.days??0,max=x.maxVisits??null;
  if(typeof alias!=='string'||(alias!==''&&!SLUG.test(alias))||!Number.isInteger(days)||days<0||days>3650||(max!==null&&(!Number.isInteger(max)||max<1||max>1000000)))return fail(400,'后缀、有效期或访问次数限制无效');
  const password=x.password??'';
  if(password!==''&&!validPassword(password))return fail(400,'访问密码需为 8 至 128 字符且不含控制字符');
  if(password!==''&&typeof env.SHORT_LINK_PASSWORD_LIMITER?.limit!=='function')return fail(503,'密码验证限流尚未配置');
  if(owner!==null){
   const challenge=await consumeShortChallenge(request,env,x.challengeToken,'short_create',now);
   if(challenge!==200)return challengeFailure(challenge,fail);
  }
  const risk=await checkReputation(target,x.reputationConsent,env,now);
  if(risk.status!==200)return reputationFailure(risk.status,fail);
  const salt=password?hex(crypto.getRandomValues(new Uint8Array(16))):null,hash=password?await passwordDigest(password,salt):null;
  const expiry=days?now+days*86400000:null;
  for(let i=0;i<5;i++){
   const slug=alias||randomSlug();
   // One write statement enforces both quotas even under concurrent requests.
   const row=owner===null
    ?await db.prepare('INSERT OR IGNORE INTO short_links(slug,target,created_at,expires_at,max_visits,password_salt,password_hash,owner_id) SELECT ?,?,?,?,?,?,?,NULL WHERE '+DOMAIN_GUARD+' RETURNING slug').bind(slug,target,now,expiry,max,salt,hash,host,host).first()
    :await db.prepare('INSERT OR IGNORE INTO short_links(slug,target,created_at,expires_at,max_visits,password_salt,password_hash,owner_id) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM short_links WHERE owner_id=? AND created_at>=? AND created_at<?)<coalesce((SELECT daily_limit FROM short_link_owner_policy WHERE owner_id=?),?) AND (SELECT count(*) FROM short_links WHERE owner_id=?)<coalesce((SELECT total_limit FROM short_link_owner_policy WHERE owner_id=?),?) AND '+POLICY_GUARD+' AND '+DOMAIN_GUARD+' RETURNING slug').bind(slug,target,now,expiry,max,salt,hash,owner,owner,dayStart,dayStart+86400000,owner,MEMBER_DAILY_LIMIT,owner,owner,MEMBER_TOTAL_LIMIT,owner,host,host).first();
   if(row)return json(201,{ok:true,slug,shortUrl:u.origin+'/s/'+slug,expiresAt:expiry,maxVisits:max,reputationChecked:risk.checked});
   if(await domainBlocked(db,host))return fail(403,'目标域名已被封禁');
   if(owner!==null){
    const quota=await db.prepare('SELECT count(*) AS total,coalesce(sum(created_at>=? AND created_at<?),0) AS daily FROM short_links WHERE owner_id=?').bind(dayStart,dayStart+86400000,owner).first();
    const policy=await ownerPolicy(db,owner);
    if(policy.blocked)return fail(403,'此账户的短链接创建已被限制');
    if(quota.total>=policy.total_limit||quota.daily>=policy.daily_limit)return fail(429,'已达到短链接创建额度');
   }
   if(alias)return fail(409,'自定义后缀已存在');
  }
  return fail(503,'随机后缀冲突，请重试');
 }catch{return fail(503,'短链接服务暂不可用')}
}
