import {reserveMediaBudget} from './media-budget.mjs';
// Cobalt HTTP 协议适配；独立服务执行媒体处理，不在 Pages 传输文件。
const hosts=['youtube.com','youtu.be','bilibili.com','b23.tv','tiktok.com','instagram.com','facebook.com','fb.watch','twitter.com','x.com','vimeo.com','dailymotion.com','dai.ly','reddit.com','redd.it','soundcloud.com','pinterest.com','pin.it','tumblr.com','twitch.tv','bsky.app','streamable.com','loom.com','newgrounds.com','ok.ru','rutube.ru','snapchat.com','vk.com','vkvideo.ru'];
const modes=['auto','audio','mute'], qualities=['max','4320','2160','1440','1080','720','480','360','240','144'], formats=['best','mp3','ogg','wav','opus'], bitrates=['320','256','128','96','64','8'], names=['classic','pretty','basic','nerdy'];
function https(value){try{if(typeof value!=='string'||value.length>8192)return null;const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null}catch{return null}}
export function mediaInput(data){if(!data||typeof data!=='object'||Array.isArray(data))return null;const u=https(data.url);if(!u||!hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return null;const downloadMode=data.downloadMode??'auto',videoQuality=data.videoQuality??'1080',audioFormat=data.audioFormat??'mp3',audioBitrate=data.audioBitrate??'128',filenameStyle=data.filenameStyle??'basic',disableMetadata=data.disableMetadata??false;if(!modes.includes(downloadMode)||!qualities.includes(videoQuality)||!formats.includes(audioFormat)||!bitrates.includes(audioBitrate)||!names.includes(filenameStyle)||typeof disableMetadata!=='boolean')return null;u.hash='';return {url:u.href,downloadMode,videoQuality,audioFormat,audioBitrate,filenameStyle,disableMetadata,localProcessing:'disabled',alwaysProxy:false}}
function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}})}
async function bounded(response,limit){const reader=response.body?.getReader();if(!reader)throw Error('empty');let size=0;const decoder=new TextDecoder();let body='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('size');body+=decoder.decode(value,{stream:true})}return JSON.parse(body+decoder.decode())}finally{try{await reader.cancel()}catch{}reader.releaseLock()}}
function publicHost(host){return host.includes('.')&&!host.endsWith('.')&&!host.includes(':')&&!/^[0-9.]+$/.test(host)&&!/\.(local|internal|localhost|test|invalid|example|onion|home|lan)$/.test(host)}
function safeLink(value,base){const u=https(value);return u&&(u.origin===base.origin||publicHost(u.hostname))?u.href:null}
export function mediaResult(data,base){if(!data||typeof data!=='object')return null;const filename=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f/\\]/g,'_').slice(0,240):'';if(data.status==='redirect'||data.status==='tunnel'){const url=safeLink(data.url,base);if(!url||data.status==='tunnel'&&new URL(url).origin!==base.origin)return null;return {status:data.status,url,filename:filename(data.filename)}}if(data.status==='picker'&&Array.isArray(data.picker)&&data.picker.length<=100){const picker=data.picker.map(x=>({type:x?.type,url:safeLink(x?.url,base)}));if(!picker.length||picker.some(x=>!['photo','video','gif'].includes(x.type)||!x.url))return null;return {status:'picker',picker,audio:safeLink(data.audio,base),audioFilename:filename(data.audioFilename)}}return null}
async function equal(a,b){const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;const ax=new Uint8Array(x),ay=new Uint8Array(y);for(let i=0;i<ax.length;i++)diff|=ax[i]^ay[i];return diff===0}
// 统一上游 429：支持秒数和标准 IMF-fixdate，限制页面冷却的最大值。
export function retryAfterSeconds(value,now=Date.now()){
 if(typeof value!=='string'||!value.trim())return 30;
 const v=value.trim();let seconds;
 if(/^\d+$/.test(v))seconds=Number(v);
 else{
  const parsed=Date.parse(v);
  if(!Number.isFinite(parsed)||new Date(parsed).toUTCString()!==v)return 30;
  seconds=Math.ceil((parsed-now)/1000);
 }
 return Math.max(1,Math.min(99999,seconds));
}
async function upstreamLimited(response){
 const wait=retryAfterSeconds(response.headers.get('Retry-After'));
 try{await response.body?.cancel()}catch{}
 return json({error:'媒体服务限流，请稍后重试',retryAfter:wait},429,{'Retry-After':String(wait)});
}
async function budgetFailure(env){
 const budget=await reserveMediaBudget(env.RHMATH_MEDIA_BUDGET_DB);
 if(budget.ok)return null;
 if(budget.status===429)return json({error:'RHMath 媒体请求预算已用尽，请稍后重试',retryAfter:budget.retryAfter},429,{'Retry-After':String(budget.retryAfter)});
 return json({error:'媒体请求预算服务暂不可用，请联系管理员'},503);
}
export async function mediaGateway(request,env,fetcher=fetch){const u=new URL(request.url),base=https(env.COBALT_API_URL),key=env.COBALT_API_KEY,access=env.RHMATH_MEDIA_ACCESS_TOKEN;const enabled=!!(base&&publicHost(base.hostname)&&base.hostname!=='cobalt.tools'&&!base.hostname.endsWith('.cobalt.tools')&&base.pathname==='/'&&!base.search&&!base.hash&&typeof key==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)&&typeof access==='string'&&access.length>=24&&access.length<=512&&typeof env.RHMATH_MEDIA_BUDGET_DB?.prepare==='function');
 if(u.pathname==='/api/media/config'&&request.method==='GET')return json({enabled,accessRequired:true});
 if(!['/api/media/resolve','/api/media/probe'].includes(u.pathname))return json({error:'未知接口'},404);
 if(request.method!=='POST')return json({error:'仅允许 POST'},405);
 if(!enabled)return json({error:'管理员尚未启用媒体服务'},503);
 if(request.headers.get('Origin')!==u.origin)return json({error:'拒绝跨站请求'},403);
 const supplied=request.headers.get('X-RHMath-Media-Access')||'';if(supplied.length>512||!await equal(supplied,access))return json({error:'访问口令错误或缺失'},401);
 if(u.pathname==='/api/media/probe'){
  const denied=await budgetFailure(env);if(denied)return denied;
  try{const r=await fetcher(base.href,{method:'GET',headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});if(r.status===429)return upstreamLimited(r);if(!r.ok){await r.body?.cancel();return json({error:'实例状态查询失败'},502)}const info=(await bounded(r,65536))?.cobalt;if(!info||typeof info.version!=='string'||!/^[-a-z0-9.+]{1,80}$/i.test(info.version)||!Array.isArray(info.services)||info.services.length>100||!info.services.every(x=>typeof x==='string'&&/^[a-z0-9_-]{1,40}$/i.test(x)))return json({error:'实例状态格式异常'},502);return json({reachable:true,version:info.version.slice(0,80),services:[...new Set(info.services)].slice(0,100)})}catch{return json({error:'实例无法连接或状态查询超时'},502)}
 }
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return json({error:'请求格式错误'},415);
 let data;try{data=mediaInput(await bounded(request,12288))}catch{}if(!data)return json({error:'请输入支持平台的 HTTPS 公开链接及有效选项'},400);
 const denied=await budgetFailure(env);if(denied)return denied;
 try{const r=await fetcher(base.href,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Api-Key '+key},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(25000)});
 if(r.status===429)return upstreamLimited(r);
 if(r.status===401||r.status===403){await r.body?.cancel();return json({error:'媒体实例鉴权失败，请联系管理员'},503)}
 const result=await bounded(r,131072);
 if(!r.ok||result?.status==='error'){const code=result?.error?.code;return json({error:'上游未能解析该链接',code:typeof code==='string'&&/^[a-z0-9._-]{1,120}$/i.test(code)?code:undefined},502)}
 if(result?.status==='local-processing')return json({error:'该媒体需要本地处理，当前未启用'},422);
 const safe=mediaResult(result,base);return safe?json(safe):json({error:'上游响应不受支持'},502);
 }catch{return json({error:'媒体服务暂时不可用或请求超时'},502)}}
