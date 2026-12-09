// Cobalt HTTP 协议适配；独立服务执行媒体处理，不在 Pages 传输文件。
const hosts=['youtube.com','youtu.be','bilibili.com','b23.tv','tiktok.com','instagram.com','facebook.com','fb.watch','twitter.com','x.com','vimeo.com','dailymotion.com','dai.ly','reddit.com','redd.it','soundcloud.com','pinterest.com','pin.it','tumblr.com','twitch.tv','bsky.app','streamable.com','loom.com','newgrounds.com','ok.ru','rutube.ru','snapchat.com','vk.com','vkvideo.ru'];
const modes=['auto','audio','mute'], qualities=['max','2160','1440','1080','720','480','360'], formats=['best','mp3','ogg','wav','opus'];
function https(value){try{if(typeof value!=='string'||value.length>8192)return null;const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null}catch{return null}}
export function mediaInput(data){if(!data||typeof data!=='object'||Array.isArray(data))return null;const u=https(data.url);if(!u||!hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return null;const downloadMode=data.downloadMode??'auto',videoQuality=data.videoQuality??'1080',audioFormat=data.audioFormat??'mp3';if(!modes.includes(downloadMode)||!qualities.includes(videoQuality)||!formats.includes(audioFormat))return null;u.hash='';return {url:u.href,downloadMode,videoQuality,audioFormat,localProcessing:'disabled',alwaysProxy:false}}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
async function bounded(response,limit){const reader=response.body?.getReader();if(!reader)throw Error('empty');let size=0;const decoder=new TextDecoder();let body='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw Error('size');body+=decoder.decode(value,{stream:true})}return JSON.parse(body+decoder.decode())}finally{try{await reader.cancel()}catch{}reader.releaseLock()}}
function safeLink(value,base){const u=https(value);if(!u)return null;const host=u.hostname;if(u.origin!==base.origin&&(!host.includes('.')||/^[0-9.]+$/.test(host)||/\.(local|internal|localhost|test|invalid|example|onion)$/.test(host)))return null;return u.href}
export function mediaResult(data,base){if(!data||typeof data!=='object')return null;const filename=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f/\\]/g,'_').slice(0,240):'';if(data.status==='redirect'||data.status==='tunnel'){const url=safeLink(data.url,base);if(!url||data.status==='tunnel'&&new URL(url).origin!==base.origin)return null;return {status:data.status,url,filename:filename(data.filename)}}if(data.status==='picker'&&Array.isArray(data.picker)&&data.picker.length<=100){const picker=data.picker.map(x=>({type:x?.type,url:safeLink(x?.url,base)}));if(!picker.length||picker.some(x=>!['photo','video','gif'].includes(x.type)||!x.url))return null;return {status:'picker',picker,audio:safeLink(data.audio,base),audioFilename:filename(data.audioFilename)}}return null}
async function equal(a,b){const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;const ax=new Uint8Array(x),ay=new Uint8Array(y);for(let i=0;i<ax.length;i++)diff|=ax[i]^ay[i];return diff===0}
export async function mediaGateway(request,env,fetcher=fetch){const u=new URL(request.url),base=https(env.COBALT_API_URL),key=env.COBALT_API_KEY,access=env.RHMATH_MEDIA_ACCESS_TOKEN;const enabled=!!(base&&base.pathname==='/'&&!base.search&&!base.hash&&typeof key==='string'&&key&&typeof access==='string'&&access.length>=24);
 if(u.pathname==='/api/media/config'&&request.method==='GET')return json({enabled,accessRequired:true});
 if(u.pathname!=='/api/media/resolve')return json({error:'未知接口'},404);
 if(request.method!=='POST')return json({error:'仅允许 POST'},405);
 if(!enabled)return json({error:'管理员尚未启用媒体服务'},503);
 if(request.headers.get('Origin')!==u.origin)return json({error:'拒绝跨站请求'},403);
 const supplied=request.headers.get('X-RHMath-Media-Access')||'';if(supplied.length>512||!await equal(supplied,access))return json({error:'访问口令错误或缺失'},401);
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return json({error:'请求格式错误'},415);
 let data;try{data=mediaInput(await bounded(request,12288))}catch{}if(!data)return json({error:'请输入支持平台的 HTTPS 公开链接及有效选项'},400);
 try{const r=await fetcher(base.href,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Api-Key '+key},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(25000)});
 if(r.status===429){await r.body?.cancel();return json({error:'媒体服务限流，请稍后重试'},429)}
 const result=await bounded(r,131072);
 if(!r.ok||result?.status==='error'){const code=result?.error?.code;return json({error:'上游未能解析该链接',code:typeof code==='string'&&/^[a-z0-9._-]{1,120}$/i.test(code)?code:undefined},502)}
 if(result?.status==='local-processing')return json({error:'该媒体需要本地处理，当前未启用'},422);
 const safe=mediaResult(result,base);return safe?json(safe):json({error:'上游响应不受支持'},502);
 }catch{return json({error:'媒体服务暂时不可用或请求超时'},502)}}
