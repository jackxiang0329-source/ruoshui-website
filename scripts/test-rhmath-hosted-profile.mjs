import test from 'node:test';
import assert from 'node:assert/strict';
import {guardPilotCredential,pilotPreset,validPilotToken,PILOT_MODELS} from '../cloudflare-rh/src/rhmath-hosted-profile.mjs';
import {aiProtocolRequest,requestAiProject,requestAiChatStream} from '../cloudflare-rh/src/latex-ai-project.js';
const origin='https://rhmath.example',key='rhmath-pilot-'+'a'.repeat(40),p=pilotPreset('rhmath-deep',origin);
const g={url:p.endpoint,key,model:p.model,protocol:p.protocol,origin};
test('fixed origin and credential class; legacy BYOK remains untouched',()=>{
 assert.equal(validPilotToken(key),true);
 for(const model of PILOT_MODELS)assert.deepEqual(pilotPreset(model,origin),{protocol:'openai',endpoint:origin+'/api/ai/v1/chat/completions',model});
 assert.equal(guardPilotCredential(g),true);
 assert.equal(guardPilotCredential({url:'https://external.example/v1/chat/completions',key:'ordinary',model:'custom',protocol:'openai',origin}),false);
 for(const changes of [{url:'https://external.example/api/ai/v1/chat/completions'},{url:'https://external.example/v1/chat/completions'},{url:p.endpoint+'?x=1'},{url:p.endpoint+'#x'},{key:'ordinary'},{model:'custom'},{protocol:'anthropic'},{origin:null}])assert.throws(()=>guardPilotCredential({...g,...changes}),/内置/);
});
test('shared request fails before fetch for token egress; valid hosted requests carry bounded output',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'location');
 Object.defineProperty(globalThis,'location',{value:{origin},configurable:true});
 try{
  const config={...p,key,messages:[{role:'user',content:'2+2'}]};
  assert.equal(aiProtocolRequest(config).body.max_tokens,8192);
  let n=0;const fetcher=async()=>{n++;throw Error('should not send')};
  await assert.rejects(requestAiProject({...config,endpoint:'https://third-party.example/v1/chat/completions',fetcher}),/内置/);
  await assert.rejects(requestAiChatStream({...config,fetcher}),/非流式/);
  assert.equal(n,0);
  const ans=await requestAiProject({...config,fetcher:async(url,options)=>{assert.equal(url,p.endpoint);assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+key);assert.equal(JSON.parse(options.body).max_tokens,8192);return Response.json({model:'@cf/openai/gpt-oss-120b',choices:[{message:{content:'4'},finish_reason:'stop'}]})}});
  assert.equal(ans,'4');
 }finally{if(previous)Object.defineProperty(globalThis,'location',previous);else delete globalThis.location}
});
