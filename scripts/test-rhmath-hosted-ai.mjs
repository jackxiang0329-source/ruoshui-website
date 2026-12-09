import test from 'node:test';
import assert from 'node:assert/strict';
import {hostedAi,MODELS,validatePilotBody} from '../cloudflare-rh/src/rhmath-hosted-ai.mjs';
const token='a'.repeat(40),url='https://example.test/api/ai/v1/chat/completions';
const body={model:'rhmath-auto',messages:[{role:'user',content:'计算 2+2'}],stream:false};
const req=(b=body,t=token,method='POST')=>new Request(url,{method,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(b)}:{})});
const success={choices:[{message:{content:'4'},finish_reason:'stop'}]};
function fixture(run=async()=>success,limit=async()=>({success:true})){
 let calls=[],limits=[];
 return {calls,limits,env:{RHMATH_AI_PILOT_ENABLED:'true',RHMATH_AI_PILOT_TOKEN:token,AI:{run:async(...args)=>{calls.push(args);return run(...args)}},AI_PILOT_LIMIT:{limit:async a=>{limits.push(a);return limit(a)}}}};
}
test('default disabled and missing limiter, unauthorized, wrong method: no inference',async()=>{
 const f=fixture();
 for(const env of [{...f.env,RHMATH_AI_PILOT_ENABLED:'false'},{...f.env,AI_PILOT_LIMIT:undefined},{...f.env,AI:undefined}])assert.equal((await hostedAi(req(),env)).status,503);
 assert.equal((await hostedAi(req(body,'wrong'),f.env)).status,401);
 assert.equal((await hostedAi(req(body,token,'GET'),f.env)).status,405);
 assert.equal(f.calls.length,0);assert.equal(f.limits.length,0);
});
test('bounded strict allowlist; no images, custom provider, tools or excessive tokens',async()=>{
 const f=fixture();
 for(const b of [{...body,model:'https://external.test'},{...body,messages:[{role:'user',content:[{type:'image_url'}]}]},{...body,max_tokens:2049},{...body,tools:[]},{...body,messages:[{role:'user',content:'a'.repeat(33000)}]},{...body,messages:[{role:'assistant',content:'4'}]}])assert.equal((await hostedAi(req(b),f.env)).status,400);
 assert.equal(f.calls.length,0);assert.equal(f.limits.length,0);
 assert.equal(validatePilotBody(body).max_tokens,2048);
});
test('fast/deep fixed model, real route metadata and completion status',async()=>{
 for(const model of ['rhmath-fast','rhmath-deep']){
  const f=fixture();const res=await hostedAi(req({...body,model}),f.env),v=await res.json();
  assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(v.model,MODELS[model]);assert.equal(v.choices[0].message.content,'4');assert.equal(f.calls[0][0],MODELS[model]);assert.equal(f.calls[0][1].max_tokens,2048);assert.equal(f.limits[0].key,'rhmath-ai-pilot');
 }
});
test('auto fallback only on explicit retired model; no fallback for quota, timeout, malformed output',async()=>{
 const f=fixture(async m=>{if(m===MODELS['rhmath-fast'])throw Object.assign(Error('retired'),{status:410});return success});
 const v=await (await hostedAi(req(),f.env)).json();assert.equal(v.model,MODELS['rhmath-deep']);assert.equal(v.rhmath.fallback,true);assert.equal(f.calls.length,2);
 for(const [run,status] of [[async()=>{throw Object.assign(Error('quota'),{status:429})},429],[async()=>{throw Error('timeout')},502],[async()=>({response:'incomplete?'}),502]]){
  const x=fixture(run);assert.equal((await hostedAi(req(),x.env)).status,status);assert.equal(x.calls.length,1);
 }
});
test('rate limit fail closed, no inference',async()=>{
 for(const limiter of [async()=>({success:false}),async()=>{throw Error('offline')}]){const f=fixture(undefined,limiter);const r=await hostedAi(req(),f.env);assert.ok([429,503].includes(r.status));assert.equal(f.calls.length,0)}
});
test('stream preserves upstream SSE, non-stream rejects unknown completion',async()=>{
 const f=fixture(async()=>new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));c.close()}}));
 const r=await hostedAi(req({...body,stream:true}),f.env);
 assert.equal(r.headers.get('content-type'),'text/event-stream');assert.equal(r.headers.get('x-rhmath-routed-model'),MODELS['rhmath-fast']);assert.equal(await r.text(),'data: [DONE]\n\n');
 const x=fixture(async()=>({choices:[{message:{content:'partial'},finish_reason:'length'}]}));assert.equal((await (await hostedAi(req(),x.env)).json()).choices[0].finish_reason,'length');
});
