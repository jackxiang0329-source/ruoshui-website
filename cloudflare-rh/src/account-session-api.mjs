import {authenticateAccount,revokeAccountSession,revokeAllAccountSessions} from './account-core.mjs';
const NAME='__Host-ruoshui-session',TOKEN=/^rs1_[0-9a-f]{64}$/;
const attrs='; Path=/; Secure; HttpOnly; SameSite=Strict';
const clear=NAME+'='+attrs+'; Max-Age=0';
// Only a trusted identity provider may call this serializer after authenticating a user.
export function accountSessionCookie(token,expiresAt,now=Date.now()){
 if(typeof token!=='string'||!TOKEN.test(token)||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(expiresAt)||expiresAt-now<1000||expiresAt-now>604800000)throw Error('Invalid cookie session');
 return NAME+'='+token+attrs+'; Max-Age='+Math.floor((expiresAt-now)/1000);
}
export function accountSessionAuthorization(request){
 const raw=request.headers.get('Cookie')||'';if(raw.length>8192)return null;
 const values=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith(NAME+'=')).map(x=>x.slice(NAME.length+1));
 return values.length===1&&TOKEN.test(values[0])?'Bearer '+values[0]:null;
}
function json(status,body,clearCookie=false,allow){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",...(clearCookie?{'Set-Cookie':clear}:{}),...(allow?{Allow:allow}:{})}})}
export async function accountSessionApi(request,env={},now=Date.now()){
 const url=new URL(request.url),path=url.pathname;
 if(env.RUOSHUI_ACCOUNT_SESSION_API===undefined||env.RUOSHUI_ACCOUNT_SESSION_API==='0')return json(404,{ok:false,error:'Account API disabled'});
 if(env.RUOSHUI_ACCOUNT_SESSION_API!=='1'||env.RUOSHUI_API_GATE!=='1'||typeof env.RUOSHUI_SENSITIVE_LIMITER?.limit!=='function'||!env.ACCOUNT_DB?.prepare)return json(503,{ok:false,error:'Account API unavailable'});
 const method=path==='/api/account/session'?'GET':(['/api/account/logout','/api/account/logout-all'].includes(path)?'POST':null);
 if(!method)return json(404,{ok:false,error:'Not found'});
 if(request.method!==method)return json(405,{ok:false,error:'Method not allowed'},false,method);
 const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
 if(url.protocol!=='https:'||(origin!==null&&origin!==url.origin)||(method==='POST'&&origin!==url.origin)||(site!==null&&!['same-origin','none'].includes(site)))return json(403,{ok:false,error:'Origin not allowed'});
 if(url.search||request.headers.has('Authorization')||request.body!==null)return json(400,{ok:false,error:'Unexpected request parameters'});
 const authorization=accountSessionAuthorization(request);
 if(!authorization)return json(401,{ok:false,error:'Unauthorized'});
 try{
  const identity=await authenticateAccount(env.ACCOUNT_DB,authorization,now);
  if(!identity)return json(401,{ok:false,error:'Unauthorized'},true);
  if(method==='GET')return json(200,{ok:true,account:{id:identity.id,role:identity.role,expiresAt:identity.expiresAt}});
  const revoked=path.endsWith('/logout-all')?await revokeAllAccountSessions(env.ACCOUNT_DB,authorization,now):await revokeAccountSession(env.ACCOUNT_DB,authorization,now);
  if(!revoked)return json(401,{ok:false,error:'Unauthorized'},true);
  return json(200,{ok:true},true);
 }catch{return json(503,{ok:false,error:'Account API unavailable'})}
}
