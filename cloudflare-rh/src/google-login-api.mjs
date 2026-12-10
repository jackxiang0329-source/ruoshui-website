import {startGoogleLogin,finishGoogleLogin,clearGoogleAttemptCookie} from './google-login-transaction.mjs';
import {accountSessionCookie} from './account-session-api.mjs';
import {GOOGLE_CALLBACK} from './google-transport.mjs';
const SITE=new URL(GOOGLE_CALLBACK).origin,START='/api/auth/google/start',CALLBACK=new URL(GOOGLE_CALLBACK).pathname;
const CENTER='/account-center.html',HEX=/^[a-f0-9]{64}$/;
export function isGoogleCallbackNavigation(request,env={}){
 const u=new URL(request.url);
 return env.RUOSHUI_GOOGLE_LOGIN==='1'&&u.origin===SITE&&u.pathname===CALLBACK&&request.method==='GET'&&request.headers.get('Origin')===null&&request.headers.get('Sec-Fetch-Mode')==='navigate'&&request.headers.get('Sec-Fetch-Dest')==='document'&&['cross-site','same-origin','none'].includes(request.headers.get('Sec-Fetch-Site'));
}
function reply(status,{location,cookies=[],allow}={}){
 const headers=new Headers({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Content-Type':'text/plain; charset=utf-8'});
 if(location)headers.set('Location',location);if(allow)headers.set('Allow',allow);for(const cookie of cookies)headers.append('Set-Cookie',cookie);
 return new Response(location?null:status===404?'登录服务尚未开放。':status===503?'登录服务暂不可用。':'登录请求无效，请返回用户中心重新发起。',{status,headers});
}
function hasSession(raw){return raw.split(';').some(x=>x.trim().startsWith('__Host-ruoshui-session='))}
async function emptyBody(request){
 const length=request.headers.get('Content-Length');if(length!==null&&length!=='0')return false;
 if(!request.body)return true;
 const reader=request.body.getReader();let timer;
 try{const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('body deadline')),1000)});for(let i=0;i<2;i++){const chunk=await Promise.race([reader.read(),stop]);if(chunk.done)return true;if(!(chunk.value instanceof Uint8Array)||chunk.value.length)return false}return false}
 catch{return false}finally{clearTimeout(timer);try{Promise.resolve(reader.cancel()).catch(()=>{})}catch{}try{reader.releaseLock()}catch{}}
}
export async function googleLoginApi(request,env={},options={}){
 const u=new URL(request.url),path=u.pathname,now=options.now||Date.now;
 if(env.RUOSHUI_GOOGLE_LOGIN===undefined||env.RUOSHUI_GOOGLE_LOGIN==='0')return reply(404);
 if(env.RUOSHUI_GOOGLE_LOGIN!=='1'||env.RUOSHUI_ACCOUNT_SESSION_API!=='1'||env.RUOSHUI_API_GATE!=='1'||typeof env.RUOSHUI_SENSITIVE_LIMITER?.limit!=='function'||typeof env.ACCOUNT_DB?.prepare!=='function')return reply(503);
 const config={clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET};
 if(typeof config.clientId!=='string'||!/^[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com$/.test(config.clientId)||typeof config.clientSecret!=='string'||!/^[!-~]{1,512}$/.test(config.clientSecret))return reply(503);
 if(u.origin!==SITE||u.hash||request.headers.has('Authorization'))return reply(400);
 const raw=request.headers.get('Cookie')||'';
 if(raw.length>8192)return reply(400);
 if(path===START){
  if(request.method!=='POST')return reply(405,{allow:'POST'});
  if(u.search||request.headers.get('Origin')!==SITE||request.headers.get('Sec-Fetch-Site')!=='same-origin')return reply(403);
  if(!await emptyBody(request))return reply(400);
  // Require explicit sign-out before starting another account login.
  if(hasSession(raw))return reply(409);
  try{const a=await startGoogleLogin(env.ACCOUNT_DB,config,{now:now()});return reply(303,{location:a.location,cookies:[a.cookie]})}catch{return reply(503)}
 }
 if(path!==CALLBACK)return reply(404);
 if(request.method!=='GET')return reply(405,{allow:'GET'});
 if(!isGoogleCallbackNavigation(request,env)||request.body!==null)return reply(403);
 const cookies=[clearGoogleAttemptCookie];
 const params=u.searchParams,allowed=new Set(['state','code','scope','authuser','prompt','error','error_description','error_uri','iss']);
 if(hasSession(raw)||u.href.length>8192||[...params.keys()].some(k=>!allowed.has(k)||params.getAll(k).length!==1)||params.has('error')||params.has('error_description')||params.has('error_uri')||params.has('iss')&&params.get('iss')!=='https://accounts.google.com'||!HEX.test(params.get('state')||'')||!/^[!-~]{1,4096}$/.test(params.get('code')||''))return reply(303,{location:CENTER+'?login=failed',cookies});
 try{
  const result=await finishGoogleLogin(env.ACCOUNT_DB,config,{state:params.get('state'),code:params.get('code'),cookie:raw},{now,fetcher:options.fetcher||fetch});
  if(!result)return reply(303,{location:CENTER+'?login=failed',cookies});
  cookies.push(accountSessionCookie(result.token,result.expiresAt,now()));return reply(303,{location:CENTER+'?login=ok',cookies});
 }catch{return reply(303,{location:CENTER+'?login=failed',cookies})}
}
