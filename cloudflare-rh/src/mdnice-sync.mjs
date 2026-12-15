// SPDX-License-Identifier: MIT
// Optional single-workspace private backup. No account creation or public bucket access.
import {validateLibrary,encodeLibrary} from '../public/toolbox/mdnice-library.js';
const MAX_BYTES=4*1024*1024,KEY='private/mdnice/library-v2.json';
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
async function verifiedSnapshot(object){
 if(!Number.isSafeInteger(object.size)||object.size<1||object.size>MAX_BYTES||!validEtag(object.httpEtag)){
  try{await object.body?.cancel()}catch{}
  throw Error('invalid_stored_snapshot');
 }
 const bytes=await readExactBody(object);
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const canonical=encodeLibrary(validateLibrary(raw));
 if(new TextEncoder().encode(canonical).byteLength>MAX_BYTES)throw Error('invalid_stored_snapshot');
 return {raw,canonical,etag:object.httpEtag};
}
export async function mdniceSync(request,env){
 const u=new URL(request.url),method=request.method,path=u.pathname;
 if(u.search||request.headers.has('Origin')&&request.headers.get('Origin')!==u.origin)return reply(403,{error:'origin_or_query_rejected'});
 if(path.startsWith('/api/mdnice/v1/images/'))return publishedImages(request,env,u);
 if(path==='/api/mdnice/v1/status')return method==='GET'?reply(200,{configured:configured(env),scope:'single-private-workspace'}):reply(405,{error:'method_not_allowed'});
 if(path!=='/api/mdnice/v1/library')return reply(404,{error:'unknown_route'});
 if(!['GET','POST'].includes(method))return reply(405,{error:'method_not_allowed'});
 if(!configured(env))return reply(503,{error:'sync_disabled'});
 try{
  // Require a separate rate limiter; throttle invalid requests too, without retaining tokens.
  const limiterKey='mdnice:'+String(request.headers.get('CF-Connecting-IP')||'unknown').slice(0,80);
  if(!(await env.MDNICE_SYNC_LIMIT.limit({key:limiterKey})).success)return reply(429,{error:'rate_limited'});
  if(!await authorized(request,env))return reply(401,{error:'unauthorized'});
  const bucket=env.MDNICE_PRIVATE_BUCKET;
  if(method==='GET'){
   const object=await bucket.get(KEY);if(!object)return reply(404,{error:'no_snapshot'});
   let snapshot;
   try{snapshot=await verifiedSnapshot(object)}catch{return reply(502,{error:'invalid_stored_snapshot'})}
   return new Response(snapshot.canonical,{status:200,headers:{...headers,ETag:snapshot.etag}});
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
  // A different revision may win between PUT and GET. Never return its ETag
  // as if it belonged to the caller's snapshot, and never retry the write.
  const stored=await bucket.get(KEY);
  if(!stored)return reply(502,{error:'snapshot_write_unconfirmed'});
  let snapshot;
  try{snapshot=await verifiedSnapshot(stored)}catch{return reply(502,{error:'snapshot_write_unconfirmed'})}
  if(snapshot.etag!==saved.httpEtag)return reply(412,{error:'snapshot_conflict'});
  if(snapshot.raw!==raw)return reply(502,{error:'snapshot_write_unconfirmed'});
  return reply(200,{ok:true}, {ETag:snapshot.etag});
 }catch{return reply(503,{error:'sync_unavailable'})}
}

// Publication is a separate opt-in feature and uses a separate bucket, never private snapshots.
const IMAGE_LIMIT=27000;
const imageConfigured=env=>env.MDNICE_IMAGES_ENABLED==='1'&&!!env.MDNICE_PUBLIC_IMAGES&&typeof env.MDNICE_IMAGE_LIMIT?.limit==='function'&&/^[a-f0-9]{64}$/.test(env.MDNICE_SYNC_TOKEN_SHA256||'');
const imageKey=slot=>'published/mdnice/slot-'+slot+'.jpg';
const digestHex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
// This is a container signature/size gate, not a complete image decoder.
export function isBoundedJpeg(bytes){
 return bytes instanceof Uint8Array&&bytes.length>=4&&bytes.length<=IMAGE_LIMIT&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
}
async function imageBytes(request){
 const len=request.headers.get('Content-Length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>IMAGE_LIMIT))throw Error('image_too_large');
 if(!request.body)throw Error('invalid_image');
 const reader=request.body.getReader(),parts=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>IMAGE_LIMIT)throw Error('image_too_large');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}
 if(!isBoundedJpeg(bytes))throw Error('invalid_image');return bytes;
}
function imageMeta(object){
 const sha=object?.customMetadata?.sha256;
 if(!/^[a-f0-9]{64}$/.test(sha||'')||!Number.isSafeInteger(object.size)||object.size<4||object.size>IMAGE_LIMIT||object.httpMetadata?.contentType!=='image/jpeg')return null;
 return sha;
}
// A hash-addressed public URL must describe the bytes actually served, not
// just R2 custom metadata. Limit allocation before consuming the body.
async function readExactBody(object){
 const reader=object.body?.getReader?.();
 if(!reader)throw Error('invalid_image_body');
 const bytes=new Uint8Array(object.size);let offset=0,complete=false;
 try{
  for(;;){
   const {value,done}=await reader.read();
   if(done){complete=true;break}
   if(!(value instanceof Uint8Array)||offset+value.byteLength>bytes.length)throw Error('invalid_image_length');
   bytes.set(value,offset);offset+=value.byteLength;
  }
 }finally{
  if(!complete){try{await reader.cancel()}catch{}}
  reader.releaseLock();
 }
 if(offset!==bytes.length)throw Error('invalid_body_length');
 return bytes;
}
async function verifiedImageBody(object,sha){
 const bytes=await readExactBody(object);
 if(!isBoundedJpeg(bytes)||await digestHex(bytes)!==sha)throw Error('invalid_image_identity');
 return bytes;
}
async function publishedImages(request,env,u){
 const method=request.method,path=u.pathname;
 if(path==='/api/mdnice/v1/images/status')return method==='GET'?reply(200,{configured:imageConfigured(env),slots:20,maxBytes:IMAGE_LIMIT}):reply(405,{error:'method_not_allowed'});
 const m=/^\/api\/mdnice\/v1\/images\/([1-9]|1[0-9]|20)(?:\/([a-f0-9]{64})\.jpg)?$/.exec(path);
 if(!m)return reply(404,{error:'unknown_route'});
 if(!imageConfigured(env))return reply(503,{error:'image_host_disabled'});
 const slot=m[1],sha=m[2],key=imageKey(slot),bucket=env.MDNICE_PUBLIC_IMAGES;
 try{
  const limitKey='mdnice-images:'+String(request.headers.get('CF-Connecting-IP')||'unknown').slice(0,80);
  if(!(await env.MDNICE_IMAGE_LIMIT.limit({key:limitKey})).success)return reply(429,{error:'rate_limited'});
  if(sha){
   if(!['GET','HEAD'].includes(method))return reply(405,{error:'method_not_allowed'});
   const object=method==='HEAD'?await bucket.head(key):await bucket.get(key);
   if(!object||imageMeta(object)!==sha){
    if(method==='GET'&&object?.body)try{await object.body.cancel()}catch{}
    return reply(404,{error:'image_not_found'});
   }
   let body=null;
   if(method==='GET')try{body=await verifiedImageBody(object,sha)}catch{return reply(502,{error:'invalid_stored_image'})}
   return new Response(body,{status:200,headers:{'Content-Type':'image/jpeg','Content-Length':String(object.size),'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'cross-origin','Referrer-Policy':'no-referrer'}});
  }
  if(method!=='POST'&&method!=='GET')return reply(405,{error:'method_not_allowed'});
  if(!await authorized(request,env))return reply(401,{error:'unauthorized'});
  const urlFor=hash=>u.origin+'/api/mdnice/v1/images/'+slot+'/'+hash+'.jpg';
  if(method==='GET'){
   // An authenticated lookup promises a usable public link, not metadata only.
   const object=await bucket.get(key);if(!object)return reply(404,{error:'empty_slot'});
   const hash=imageMeta(object);
   if(!hash){
    try{await object.body?.cancel()}catch{}
    return reply(502,{error:'invalid_image_metadata'});
   }
   try{await verifiedImageBody(object,hash)}catch{return reply(502,{error:'invalid_stored_image'})}
   return reply(200,{slot:Number(slot),sha256:hash,url:urlFor(hash)});
  }
  if(request.headers.get('If-None-Match')!=='*'||request.headers.has('If-Match'))return reply(428,{error:'conditional_write_required'});
  if(request.headers.get('Content-Type')!=='image/jpeg')return reply(415,{error:'unsupported_type'});
  let bytes;
  try{bytes=await imageBytes(request)}catch(e){return reply(e.message==='image_too_large'?413:400,{error:e.message==='image_too_large'?'image_too_large':'invalid_image'})}
  const hash=await digestHex(bytes);
  const saved=await bucket.put(key,bytes,{onlyIf:new Headers({'If-None-Match':'*'}),sha256:hash,httpMetadata:{contentType:'image/jpeg',cacheControl:'public, max-age=300'},customMetadata:{sha256:hash}});
  if(saved===null)return reply(412,{error:'slot_occupied'});
  // Conditional creation is not proof of successful delivery. Verify actual
  // stored bytes before reporting success; never retry or overwrite here.
  const stored=await bucket.get(key);
  if(!stored||imageMeta(stored)!==hash){
   try{await stored?.body?.cancel()}catch{}
   return reply(502,{error:'image_write_unconfirmed'});
  }
  try{await verifiedImageBody(stored,hash)}catch{return reply(502,{error:'image_write_unconfirmed'})}
  return reply(201,{slot:Number(slot),sha256:hash,url:urlFor(hash)});
 }catch{return reply(503,{error:'image_host_unavailable'})}
}
