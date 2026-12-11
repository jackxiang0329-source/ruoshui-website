// MIT — native implementation; no third-party shortener code.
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
export async function shortLinks(request,env,now=Date.now()){
 const u=new URL(request.url),p=u.pathname,db=env.SHORT_LINK_DB;
 if(env.RUOSHUI_SHORT_LINKS!=='1')return fail(404,'短链接服务尚未启用');
 if(!db?.prepare)return fail(503,'短链接数据库尚未绑定');
 if(u.protocol!=='https:')return fail(403,'仅支持 HTTPS 服务入口');
 try{
  if(p.startsWith('/s/')){
   if(!['GET','HEAD'].includes(request.method))return fail(405,'请求方法不允许');
   const slug=p.slice(3);if(!SLUG.test(slug))return fail(404,'短链接不存在');
   const condition='slug=? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?) AND (max_visits IS NULL OR visits<max_visits)';
   const query=request.method==='HEAD'?'SELECT target FROM short_links WHERE '+condition:'UPDATE short_links SET visits=visits+1 WHERE '+condition+' RETURNING target';
   const row=await db.prepare(query).bind(slug,now).first();if(!row)return fail(404,'短链接不存在、已停用或已到期');
   let target;try{target=targetUrl(row.target,u.origin)}catch{return fail(410,'目标地址已失效')}
   return new Response(null,{status:302,headers:{...headers,Location:target}});
  }
  if(env.RUOSHUI_API_GATE!=='1')return fail(503,'创建与管理需要启用站点 API 安全网关');
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  if((origin&&origin!==u.origin)||(site&&!['same-origin','none'].includes(site)))return fail(403,'禁止跨站管理请求');
  if(!await authorized(request,env))return fail(401,'需要短链接专用管理员令牌');
  if(p==='/api/short-links/list'&&request.method==='GET'){
   const rows=await db.prepare('SELECT slug,target,created_at,expires_at,max_visits,visits,revoked_at FROM short_links ORDER BY created_at DESC,slug LIMIT 200').bind().all();
   return json(200,{ok:true,items:rows.results||[],limit:200});
  }
  if(p==='/api/short-links/resolve'&&request.method==='POST'){
   let x;try{x=await body(request)}catch{return fail(400,'JSON 请求无效或过大')}
   const slug=x.slug;if(typeof slug!=='string'||!SLUG.test(slug))return fail(400,'短链标识无效');
   const row=await db.prepare('SELECT slug,target,created_at,expires_at,max_visits,visits,revoked_at FROM short_links WHERE slug=?').bind(slug).first();
   return row?json(200,{ok:true,item:row,active:row.revoked_at===null&&(row.expires_at===null||row.expires_at>now)&&(row.max_visits===null||row.visits<row.max_visits)}):fail(404,'短链接不存在');
  }
  if(request.method!=='POST')return fail(405,'请求方法不允许');
  if(!['/api/short-links/create','/api/short-links/revoke'].includes(p))return fail(404,'接口不存在');
  let x;try{x=await body(request)}catch{return fail(400,'JSON 请求无效或过大')}
  if(p.endsWith('/revoke')){
   if(typeof x.slug!=='string'||!SLUG.test(x.slug))return fail(400,'短链标识无效');
   const row=await db.prepare('UPDATE short_links SET revoked_at=? WHERE slug=? AND revoked_at IS NULL RETURNING slug').bind(now,x.slug).first();
   return row?json(200,{ok:true}):fail(404,'短链接不存在或已停用');
  }
  let target;try{target=targetUrl(x.target,u.origin)}catch{return fail(400,'目标须为有效的公开 HTTP(S) 域名网址，且不可指向本站短链或接口')}
  const alias=x.slug??'',days=x.days??0,max=x.maxVisits??null;
  if(typeof alias!=='string'||(alias!==''&&!SLUG.test(alias))||!Number.isInteger(days)||days<0||days>3650||(max!==null&&(!Number.isInteger(max)||max<1||max>1000000)))return fail(400,'后缀、有效期或访问次数限制无效');
  const expiry=days?now+days*86400000:null;
  for(let i=0;i<5;i++){
   const slug=alias||randomSlug();
   const row=await db.prepare('INSERT OR IGNORE INTO short_links(slug,target,created_at,expires_at,max_visits) VALUES(?,?,?,?,?) RETURNING slug').bind(slug,target,now,expiry,max).first();
   if(row)return json(201,{ok:true,slug,shortUrl:u.origin+'/s/'+slug,expiresAt:expiry,maxVisits:max});
   if(alias)return fail(409,'自定义后缀已存在');
  }
  return fail(503,'随机后缀冲突，请重试');
 }catch{return fail(503,'短链接服务暂不可用')}
}
