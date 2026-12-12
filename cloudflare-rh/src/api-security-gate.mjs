import {isGoogleCallbackNavigation} from './google-callback-boundary.mjs';
// Opt-in outer API boundary. Existing per-route authorization and body limits remain mandatory.
const BINDINGS=Object.freeze({read:'RUOSHUI_READ_LIMITER',write:'RUOSHUI_WRITE_LIMITER',sensitive:'RUOSHUI_SENSITIVE_LIMITER'});
function clientIp(v){
 if(typeof v!=='string'||v.length>64||!/^[0-9a-f:.]+$/i.test(v))return null;
 if(/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v)&&v.split('.').every(x=>Number(x)<=255))return v.split('.').map(Number).join('.');
 if(!v.includes(':'))return null;
 try{return new URL('http://['+v+']/').hostname.toLowerCase()}catch{return null}
}
export function apiClass(path,method){
 if(path!=='/api'&&!path.startsWith('/api/'))return null;
 if(/^\/api\/(?:admin|account|auth)(?:\/|$)/.test(path)||path.startsWith('/api/short-links/mod/')||path.startsWith('/api/open-math/local/admin/')||/^\/api\/network-lab\/(?:download|upload|intel|rdap)$/.test(path))return 'sensitive';
 return method==='GET'||method==='HEAD'?'read':'write';
}
function deny(status,error){return new Response(JSON.stringify({ok:false,error}),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status===429?{'Retry-After':'60'}:{})}})}
export async function apiSecurityGate(request,env={},{timeoutMs=2000}={}){
 const url=new URL(request.url),path=url.pathname,group=apiClass(path,request.method);
 if(!group||env.RUOSHUI_API_GATE===undefined||env.RUOSHUI_API_GATE==='0')return null;
 if(env.RUOSHUI_API_GATE!=='1')return deny(503,'安全网关配置无效');
 if(url.href.length>8192||path.length>1024)return deny(414,'请求地址过长');
 if(/%(?:2f|5c|00)/i.test(path))return deny(400,'请求路径无效');
 if(!['GET','HEAD','POST'].includes(request.method))return deny(405,'请求方法不允许');
 if(group!=='read'&&!isGoogleCallbackNavigation(request,env)){
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  if((origin!==null&&origin!==url.origin)||site==='cross-site'||site==='same-site')return deny(403,'禁止跨站敏感请求');
 }
 const length=request.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4*1024*1024))return deny(413,'请求过大或长度无效');
 const limiter=env[BINDINGS[group]],ip=clientIp(request.headers.get('CF-Connecting-IP'));
 if(typeof limiter?.limit!=='function'||!ip)return deny(503,'安全限流未配置或来源不可用');
 let timer;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('deadline')),timeoutMs)});
  const result=await Promise.race([limiter.limit({key:group+':'+ip}),timeout]);
  if(result?.success===true)return null;
  if(result?.success===false)return deny(429,'请求过于频繁');
  return deny(503,'安全限流不可用');
 }catch{return deny(503,'安全限流不可用')}finally{clearTimeout(timer)}
}
