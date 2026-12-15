import {validPilotToken} from './rhmath-hosted-profile.mjs';
// Hosted open-weight model pilot. Disabled unless a separate secret and limiter are configured.
export const MODELS=Object.freeze({
 'rhmath-fast':'@cf/openai/gpt-oss-20b',
 'rhmath-deep':'@cf/openai/gpt-oss-120b',
 'rhmath-vision':'@cf/qwen/qwen3.8-27b'
});
const PATH='/api/ai/v1/chat/completions';
const MAX_BYTES=1500000,MAX_TOKENS=2048,DEEP_TOKENS=8192,MAX_IMAGE_BASE64=1398104;
const STATUS='/api/ai/v1/status';
const caps={maxCalls:40,maxOutputTokens:65536,maxImages:8};
export function pilotConfigured(env){
 const key=env.RHMATH_AI_PILOT_TOKEN;
 const budget=env.AI_PILOT_BUDGET;
 // Reject obvious runtime aliasing; distinct wrappers do not prove distinct physical D1 IDs.
 if([env.DB,env.ACCOUNT_DB,env.CATALOG_DB,env.STUDY_DB].some(binding=>binding!=null&&binding===budget))return false;
 return env.RHMATH_AI_PILOT_ENABLED==='true'&&validPilotToken(key)&&typeof env.AI?.run==='function'&&typeof env.AI_PILOT_LIMIT?.limit==='function'&&typeof budget?.prepare==='function';
}
// A dedicated D1 database, separate from RHMath production research data.
// One atomic statement reserves a bounded attempt before invoking a provider.
export const RESERVE_SQL=`INSERT INTO ai_pilot_daily(day,calls,output_tokens,images)
SELECT ?,1,?,? WHERE ?<=? AND ?<=?
ON CONFLICT(day) DO UPDATE SET calls=calls+1,output_tokens=output_tokens+excluded.output_tokens,images=images+excluded.images
WHERE calls<? AND output_tokens+excluded.output_tokens<=? AND images+excluded.images<=?`;
export async function reservePilotAttempt(db,{max_tokens,images},now=Date.now()){
 const day=new Date(now).toISOString().slice(0,10);
 const r=await db.prepare(RESERVE_SQL).bind(day,max_tokens,images,max_tokens,caps.maxOutputTokens,images,caps.maxImages,caps.maxCalls,caps.maxOutputTokens,caps.maxImages).run();
 if(r?.success!==true||!Number.isSafeInteger(r?.meta?.changes)||r.meta.changes<0||r.meta.changes>1)throw Error('invalid_budget_receipt');
 return r.meta.changes===1;
}
function imagePart(p){
 if(!p||Object.keys(p).length!==2||p.type!=='image_url'||!p.image_url||Object.keys(p.image_url).length!==1||typeof p.image_url.url!=='string')throw Error('image_shape');
 const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(p.image_url.url);
 if(!m||m[2].length>MAX_IMAGE_BASE64||m[2].length%4!==0)throw Error('image_format');
 const bytes=atob(m[2]);if(bytes.length>1048576||bytes.length<12)throw Error('image_size');
 if((m[1]==='png'&&!bytes.startsWith('\x89PNG\r\n\x1a\n'))||(m[1]==='jpeg'&&!bytes.startsWith('\xff\xd8\xff'))||(m[1]==='webp'&&!(bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP')))throw Error('image_signature');
 return {type:'image_url',image_url:{url:p.image_url.url}};
}
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(status,code)=>reply({error:{code,message:code}},status);
function authorized(request,env){
 const secret=env.RHMATH_AI_PILOT_TOKEN;
 if(!validPilotToken(secret))return false;
 const candidate=request.headers.get('Authorization')||'',expected='Bearer '+secret;
 if(candidate.length!==expected.length)return false;
 let delta=0;for(let i=0;i<expected.length;i++)delta|=candidate.charCodeAt(i)^expected.charCodeAt(i);
 return delta===0;
}
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error('body');
 const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES)throw Error('size');text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export function validatePilotBody(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['model','messages','stream','max_tokens'].includes(k)))throw Error('unsupported_parameter');
 if(!Object.hasOwn(MODELS,body.model)&&body.model!=='rhmath-auto')throw Error('unknown_model');
 if(body.stream!==undefined&&typeof body.stream!=='boolean')throw Error('invalid_stream');
 if(!Array.isArray(body.messages)||body.messages.length<1||body.messages.length>24)throw Error('invalid_messages');
 let size=0,images=0;
 const countText=t=>{if(typeof t!=='string'||!t.trim())throw Error('invalid_text');size+=new TextEncoder().encode(t).byteLength;return t};
 const messages=body.messages.map((m,index)=>{
  if(!m||Object.keys(m).some(k=>!['role','content'].includes(k))||!['system','user','assistant'].includes(m.role))throw Error('message_shape');
  if(typeof m.content==='string')return {role:m.role,content:countText(m.content)};
  if(!['rhmath-auto','rhmath-vision'].includes(body.model)||m.role!=='user'||index!==body.messages.length-1||!Array.isArray(m.content)||(m.content.length<2||m.content.length>4))throw Error('image_route');
  const img=m.content.at(-1),text=m.content.slice(0,-1).map(t=>{if(t?.type!=='text'||Object.keys(t).length!==2)throw Error('text_part');return countText(t.text)}).join('\n');
  images++;return {role:m.role,content:[{type:'text',text},imagePart(img)]};
 });
 if(size>24000||messages.at(-1).role!=='user'||(body.model==='rhmath-vision'&&!images))throw Error('message_limit');
 const max_tokens=body.max_tokens??MAX_TOKENS,ceiling=body.model==='rhmath-deep'?DEEP_TOKENS:MAX_TOKENS;
 if(!Number.isSafeInteger(max_tokens)||max_tokens<1||max_tokens>ceiling||images&&body.stream===true)throw Error('token_or_stream_limit');
 return {model:body.model,messages,max_tokens,stream:body.stream===true,images};
}
export async function hostedAi(request,env){
 const path=new URL(request.url).pathname;
 if(path===STATUS){
  if(request.method!=='GET')return fail(405,'method_not_allowed');
  return reply({configured:pilotConfigured(env),verified:false,models:['rhmath-auto',...Object.keys(MODELS)],scope:'configuration only; no inference'});
 }
 if(path!==PATH)return fail(404,'unknown_route');
 if(request.method!=='POST')return fail(405,'method_not_allowed');
 if(!pilotConfigured(env))return fail(503,'pilot_disabled');
 if(!authorized(request,env))return fail(401,'unauthorized');
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(415,'json_required');
 let body;try{body=validatePilotBody(await readBody(request))}catch{return fail(400,'invalid_or_oversized_text_request')}
 if(request.signal.aborted)return fail(400,'cancelled');
 // A single shared limiter key is deliberate; no client-controlled bucket or arbitrary upstream.
 try{const limit=await env.AI_PILOT_LIMIT.limit({key:'rhmath-ai-pilot'});if(!limit?.success)return fail(429,'pilot_rate_limit')}catch{return fail(503,'limiter_unavailable')}
 const candidates=body.images?[MODELS['rhmath-vision']]:body.model==='rhmath-auto'?[MODELS['rhmath-fast'],MODELS['rhmath-deep']]:[MODELS[body.model]];
 for(let i=0;i<candidates.length;i++){
  const model=candidates[i];
  try{if(!await reservePilotAttempt(env.AI_PILOT_BUDGET,body))return fail(429,'daily_budget_exhausted')}catch{return fail(503,'budget_unavailable')}
  try{
   if(request.signal.aborted)return fail(400,'cancelled');
   // Fallback only for an explicit missing/retired model, never on unknown/timeout/quota errors.
   const result=await env.AI.run(model,{messages:body.messages,...(body.images?{max_completion_tokens:body.max_tokens,reasoning_effort:'low'}:{max_tokens:body.max_tokens}),stream:body.stream});
   if(request.signal.aborted)return fail(400,'cancelled');
   if(body.stream){
    if(!(result instanceof ReadableStream))return fail(502,'unexpected_stream');
    return new Response(result,{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-RHMath-Routed-Model':model}});
   }
   // Current chat-completion shape, plus the legacy Workers AI text response.
   const choice=result?.choices?.[0];
   if(choice&&typeof choice.message?.content==='string'&&choice.message.content.trim()&&['stop','length'].includes(choice.finish_reason)){
    return reply({object:'chat.completion',model,choices:[{index:0,message:{role:'assistant',content:choice.message.content},finish_reason:choice.finish_reason}],...(result.usage&&typeof result.usage==='object'?{usage:result.usage}:{}),rhmath:{requested:body.model,routed:model,fallback:i>0}});
   }
   // A legacy bare response has no reliable completion status. Do not label it complete.
   return fail(502,'unverified_completion');
  }catch(error){
   const status=error?.status??error?.statusCode;
   if(i+1<candidates.length&&(status===404||status===410))continue;
   return fail(status===429?429:502,'upstream_unavailable');
  }
 }
 return fail(502,'upstream_unavailable');
}
