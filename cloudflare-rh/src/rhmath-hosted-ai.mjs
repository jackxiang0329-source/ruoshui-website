// Hosted open-weight model pilot. Disabled unless a separate secret and limiter are configured.
export const MODELS=Object.freeze({
 'rhmath-fast':'@cf/openai/gpt-oss-20b',
 'rhmath-deep':'@cf/openai/gpt-oss-120b'
});
const PATH='/api/ai/v1/chat/completions';
const MAX_BYTES=32768,MAX_TOKENS=2048;
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(status,code)=>reply({error:{code,message:code}},status);
function authorized(request,env){
 const secret=env.RHMATH_AI_PILOT_TOKEN;
 if(typeof secret!=='string'||secret.length<32||secret.length>256)return false;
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
 let size=0;
 const messages=body.messages.map(m=>{
  if(!m||Object.keys(m).some(k=>!['role','content'].includes(k))||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim())throw Error('text_only');
  size+=new TextEncoder().encode(m.content).byteLength;
  return {role:m.role,content:m.content};
 });
 if(size>24000||messages.at(-1).role!=='user')throw Error('message_limit');
 const max_tokens=body.max_tokens??MAX_TOKENS;
 if(!Number.isSafeInteger(max_tokens)||max_tokens<1||max_tokens>MAX_TOKENS)throw Error('token_limit');
 return {model:body.model,messages,max_tokens,stream:body.stream===true};
}
export async function hostedAi(request,env){
 if(new URL(request.url).pathname!==PATH)return fail(404,'unknown_route');
 if(request.method!=='POST')return fail(405,'method_not_allowed');
 if(env.RHMATH_AI_PILOT_ENABLED!=='true'||!env.AI?.run||!env.AI_PILOT_LIMIT?.limit||!env.RHMATH_AI_PILOT_TOKEN)return fail(503,'pilot_disabled');
 if(!authorized(request,env))return fail(401,'unauthorized');
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(415,'json_required');
 let body;try{body=validatePilotBody(await readBody(request))}catch{return fail(400,'invalid_or_oversized_text_request')}
 if(request.signal.aborted)return fail(400,'cancelled');
 // A single shared limiter key is deliberate; no client-controlled bucket or arbitrary upstream.
 try{const limit=await env.AI_PILOT_LIMIT.limit({key:'rhmath-ai-pilot'});if(!limit?.success)return fail(429,'pilot_rate_limit')}catch{return fail(503,'limiter_unavailable')}
 const candidates=body.model==='rhmath-auto'?[MODELS['rhmath-fast'],MODELS['rhmath-deep']]:[MODELS[body.model]];
 for(let i=0;i<candidates.length;i++){
  const model=candidates[i];
  try{
   if(request.signal.aborted)return fail(400,'cancelled');
   // Fallback only for an explicit missing/retired model, never on unknown/timeout/quota errors.
   const result=await env.AI.run(model,{messages:body.messages,max_tokens:body.max_tokens,stream:body.stream});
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
