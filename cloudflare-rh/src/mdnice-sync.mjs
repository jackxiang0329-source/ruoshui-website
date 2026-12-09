// SPDX-License-Identifier: MIT
// Optional single-workspace private backup. No account creation or public bucket access.
import {validateLibrary,encodeLibrary} from '../public/toolbox/mdnice-library.js';
const MAX_BYTES=5*1024*1024,KEY='private/mdnice/library-v2.json';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(status,data,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
const configured=env=>env.MDNICE_SYNC_ENABLED==='1'&&!!env.MDNICE_PRIVATE_BUCKET&&typeof env.MDNICE_SYNC_LIMIT?.limit==='function'&&/^[a-f0-9]{64}$/.test(env.MDNICE_SYNC_TOKEN_SHA256||'');
async function authorized(request,env){
 const m=/^Bearer (rhmath-sync-[A-Za-z0-9_-]{43,128})$/.exec(request.headers.get('Authorization')||'');
 if(!m)return false;
 const data=new TextEncoder().encode(m[1]),bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
 const digest=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 let diff=0;for(let i=0;i<64;i++)diff|=digest.charCodeAt(i)^env.MDNICE_SYNC_TOKEN_SHA256.charCodeAt(i);
 return diff===0;
}
async function boundedText(request){
 const length=request.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))throw Error('payload_too_large');
 if(!request.body)throw Error('invalid_backup');
 const reader=request.body.getReader(),chunks=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw Error('payload_too_large');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
const validEtag=v=>typeof v==='string'&&/^"[A-Za-z0-9_-]{1,128}"$/.test(v);
export async function mdniceSync(request,env){
 const u=new URL(request.url),method=request.method,path=u.pathname;
 if(u.search||request.headers.has('Origin')&&request.headers.get('Origin')!==u.origin)return reply(403,{error:'origin_or_query_rejected'});
 if(path==='/api/mdnice/v1/status')return method==='GET'?reply(200,{configured:configured(env),scope:'single-private-workspace'}):reply(405,{error:'method_not_allowed'});
 if(path!=='/api/mdnice/v1/library')return reply(404,{error:'unknown_route'});
 if(!['GET','PUT'].includes(method))return reply(405,{error:'method_not_allowed'});
 if(!configured(env))return reply(503,{error:'sync_disabled'});
 try{
  // Require a separate rate limiter; throttle invalid requests too, without retaining tokens.
  const limiterKey='mdnice:'+String(request.headers.get('CF-Connecting-IP')||'unknown').slice(0,80);
  if(!(await env.MDNICE_SYNC_LIMIT.limit({key:limiterKey})).success)return reply(429,{error:'rate_limited'});
  if(!await authorized(request,env))return reply(401,{error:'unauthorized'});
  const bucket=env.MDNICE_PRIVATE_BUCKET;
  if(method==='GET'){
   const object=await bucket.get(KEY);if(!object)return reply(404,{error:'no_snapshot'});
   if(object.size>MAX_BYTES||!validEtag(object.httpEtag))return reply(502,{error:'invalid_stored_snapshot'});
   const raw=encodeLibrary(validateLibrary(await object.text()));
   return new Response(raw,{status:200,headers:{...headers,ETag:object.httpEtag}});
  }
  const match=request.headers.get('If-Match'),none=request.headers.get('If-None-Match');
  if(!((validEtag(match)&&none===null)||(match===null&&none==='*')))return reply(428,{error:'conditional_write_required'});
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reply(415,{error:'unsupported_type'});
  let raw;
  try{raw=encodeLibrary(validateLibrary(await boundedText(request)))}catch(e){return reply(e.message==='payload_too_large'?413:400,{error:e.message==='payload_too_large'?'payload_too_large':'invalid_backup'})}
  if(new TextEncoder().encode(raw).byteLength>MAX_BYTES)return reply(413,{error:'payload_too_large'});
  const conditional=new Headers(match?{'If-Match':match}:{'If-None-Match':'*'});
  const saved=await bucket.put(KEY,raw,{onlyIf:conditional,httpMetadata:{contentType:'application/json',cacheControl:'no-store'}});
  if(saved===null)return reply(412,{error:'snapshot_conflict'});
  if(!validEtag(saved.httpEtag))return reply(502,{error:'invalid_storage_response'});
  return reply(200,{ok:true}, {ETag:saved.httpEtag});
 }catch{return reply(503,{error:'sync_unavailable'})}
}
