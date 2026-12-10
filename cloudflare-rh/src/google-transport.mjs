// Trusted server only. No HTTP routes or session issuance.
const AUTH='https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN='https://oauth2.googleapis.com/token';
const KEYS='https://www.googleapis.com/oauth2/v3/certs';
import {GOOGLE_CALLBACK} from './google-callback-boundary.mjs';
export {GOOGLE_CALLBACK};
const HEX=/^[a-f0-9]{64}$/, CLIENT=/^[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com$/;
function client(v){if(typeof v!=='string'||!CLIENT.test(v))throw Error('Invalid Google client configuration')}
function secret(v){if(typeof v!=='string'||!HEX.test(v))throw Error('Invalid login attempt')}
export function googleAuthorizationUrl({clientId,state,nonce,challenge}={}){
 client(clientId);secret(state);secret(nonce);if(typeof challenge!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(challenge))throw Error('Invalid PKCE challenge');
 const u=new URL(AUTH);u.search=new URLSearchParams({client_id:clientId,redirect_uri:GOOGLE_CALLBACK,response_type:'code',scope:'openid',state,nonce,code_challenge:challenge,code_challenge_method:'S256'}).toString();return u.href;
}
function cancel(target){try{Promise.resolve(target?.cancel()).catch(()=>{})}catch{}}
async function boundedJson(url,options,{fetcher=fetch,timeout=8000}={}){
 if(!Number.isInteger(timeout)||timeout<1||timeout>15000)throw Error('Invalid Google deadline');
 const controller=new AbortController();let timer,reader,response;const max=65536;
 const expired=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('deadline'))},timeout)});
 try{
  response=await Promise.race([Promise.resolve().then(()=>fetcher(url,{...options,redirect:'error',cache:'no-store',signal:controller.signal})).then(r=>{if(controller.signal.aborted)cancel(r?.body);return r}),expired]);
  if(response.status!==200||response.redirected||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('response');
  const len=response.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>max))throw Error('size');
  if(!response.body)throw Error('body');reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
  for(;;){const {done,value}=await Promise.race([reader.read(),expired]);if(done)break;if(!(value instanceof Uint8Array)||!value.length||(size+=value.length)>max)throw Error('size');text+=decoder.decode(value,{stream:true})}
  const data=JSON.parse(text+decoder.decode());if(!data||typeof data!=='object'||Array.isArray(data))throw Error('shape');return data;
 }catch{controller.abort();if(reader)cancel(reader);else cancel(response?.body);throw Error('Google identity service unavailable')}
 finally{clearTimeout(timer);if(reader)try{reader.releaseLock()}catch{}}
}
export async function fetchGoogleKeys(options){
 const data=await boundedJson(KEYS,{method:'GET',headers:{Accept:'application/json'}},options);
 if(!Array.isArray(data.keys)||data.keys.length<1||data.keys.length>32||data.keys.some(k=>!k||typeof k!=='object'||Array.isArray(k)))throw Error('Invalid Google key response');
 return {keys:data.keys};
}
export async function exchangeGoogleCode({clientId,clientSecret,code,verifier}={},options){
 client(clientId);secret(verifier);
 if(typeof clientSecret!=='string'||!/^[!-~]{1,512}$/.test(clientSecret)||typeof code!=='string'||!/^[!-~]{1,4096}$/.test(code))throw Error('Invalid Google exchange configuration');
 const body=new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,code_verifier:verifier,redirect_uri:GOOGLE_CALLBACK,grant_type:'authorization_code'});
 const data=await boundedJson(TOKEN,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body},options);
 if(typeof data.id_token!=='string'||data.id_token.length>16384||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(data.id_token))throw Error('Invalid Google token response');
 // Discard OAuth access/refresh tokens and other response fields. ID token still requires local verification.
 return data.id_token;
}
