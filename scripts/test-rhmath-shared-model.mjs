import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROFILE_KEY,validateModelProfile,saveModelProfile,readModelProfile,clearModelProfile,mountModelProfile,bindModelEdits} from '../cloudflare-rh/src/latex-ai-shared-profile.js';
const presets=JSON.parse(readFileSync(new URL('../src/services/deviceApiPresets.json',import.meta.url),'utf8'));
for(const [id,p] of Object.entries(presets)){const v=validateModelProfile({protocol:p.protocol,endpoint:p.endpoint,model:p.model||'actual-model'});assert.equal(v.endpoint,p.endpoint,id)}
const p={protocol:'openai',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-chat'};
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
assert.equal(readModelProfile(storage),null);assert.deepEqual(saveModelProfile(storage,p),p);assert.deepEqual(readModelProfile(storage),p);
for(const bad of [{...p,key:'secret'},{...p,vision:true},{...p,endpoint:'http://api.example.com/v1/chat/completions'},{...p,endpoint:'https://secret@api.example.com/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions?key=secret'},{...p,endpoint:'https://api.example.com/secret/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions#secret'},{...p,protocol:'responses'},{...p,model:''},{...p,model:'has space'}])assert.throws(()=>saveModelProfile(storage,bad));
assert.deepEqual(readModelProfile(storage),p);
data.set(PROFILE_KEY,JSON.stringify({...p,key:'secret'}));assert.throws(()=>readModelProfile(storage));clearModelProfile(storage);assert.equal(readModelProfile(storage),null);
let applied=null,allowed=true,approved=false;const buttons={save:{},load:{},clear:{},status:{}};
mountModelProfile({...buttons,read:()=>p,apply:v=>{applied=v},canChange:()=>allowed,storage:()=>storage,approve:()=>approved});
buttons.save.onclick();assert.equal(readModelProfile(storage),null);approved=true;buttons.save.onclick();assert.deepEqual(readModelProfile(storage),p);
allowed=false;buttons.load.onclick();assert.equal(applied,null);allowed=true;buttons.load.onclick();assert.deepEqual(applied,p);
buttons.clear.onclick();assert.equal(readModelProfile(storage),null);
console.log('13个现有预设、四协议非密钥共享合同、非法路径与凭据拒绝、显式确认及执行期间阻断通过');

let invalidations=0;const inputs=[new EventTarget(),new EventTarget()];bindModelEdits(inputs,()=>invalidations++);inputs[0].dispatchEvent(new Event('input'));inputs[1].dispatchEvent(new Event('input'));inputs[0].dispatchEvent(new Event('change'));assert.equal(invalidations,2);


// Both the existing workbench and personal workspace use exactly the same module functions.
const shared=await import('../cloudflare-rh/public/ruoshui-model-profile.mjs');
const endpoint=await import('../cloudflare-rh/public/ruoshui-ai-endpoint.mjs');
const original=await import('../cloudflare-rh/src/latex-ai-project.js');
assert.equal(shared.PROFILE_KEY,PROFILE_KEY);
assert.equal(shared.validateModelProfile,validateModelProfile);
assert.equal(shared.saveModelProfile,saveModelProfile);
assert.equal(shared.readModelProfile,readModelProfile);
assert.equal(original.aiEndpoint,endpoint.aiEndpoint);
// WHATWG URL normalization must not turn a malformed address into a trusted profile.
const canonical='https://api.example.com/v1/chat/completions';
const malformed=[canonical+'?',canonical+'#',canonical.replace('://','://@'),canonical.replace('://','://:@'),canonical.replace('://',':'),canonical.replace('://',':///'),canonical.replace('example','exa\tmple'),canonical.replace('example','exa\nmple'),canonical.replace('/v1/','\\v1\\')];
for(const address of malformed){
 assert.throws(()=>endpoint.aiEndpoint(address));
 assert.throws(()=>shared.validateModelProfile({protocol:'openai',endpoint:address,model:'m'}));
}
for(const [protocol,address,model,expected] of [
 ['openai',canonical,'m',canonical],
 ['responses','https://api.example.com/v1/responses','m','https://api.example.com/v1/responses'],
 ['anthropic','https://api.example.com/v1/messages','m','https://api.example.com/v1/messages'],
 ['gemini','https://api.example.com/v1beta/models/','gemini-test','https://api.example.com/v1beta/models/gemini-test:generateContent'],
 ['openai','HTTPS://api.example.com:443/v1/chat/completions','m',canonical],
 ['openai','  '+canonical+'  ','m',canonical],
 ['openai','https://[::1]:8443/v1/chat/completions','m','https://[::1]:8443/v1/chat/completions'],
 ['openai','https://api.example.com/custom%20route/chat/completions','m','https://api.example.com/custom%20route/chat/completions']
])assert.equal(endpoint.aiEndpoint(address,protocol,model),expected);
for(const address of [null,undefined,{},'http://api.example.com/v1/chat/completions',canonical+'?key=secret',canonical+'#secret','https://secret@api.example.com/v1/chat/completions',canonical.replace('/v1/','/with space/')])assert.throws(()=>endpoint.aiEndpoint(address));
console.log('统一模型地址解析：拒绝9种隐式规范化输入、保留8种兼容地址、8项额外拒绝及共享配置回归通过');
for(const [protocol,address,model] of [
 ['openai','https://api.example.com/v1/chat/completions','test-model'],
 ['responses','https://api.example.com/v1/responses','test-model'],
 ['anthropic','https://api.example.com/v1/messages','test-model'],
 ['gemini','https://api.example.com/v1beta/models/','test-model']
]){
 const value={protocol,endpoint:address,model};
 shared.saveModelProfile(storage,value);
 assert.deepEqual(readModelProfile(storage),value);
 assert.throws(()=>shared.validateModelProfile({...value,endpoint:address+'?key=secret'}));
 assert.throws(()=>shared.validateModelProfile({...value,key:'secret'}));
}
shared.clearModelProfile(storage);assert.equal(readModelProfile(storage),null);
console.log('个人工作台与原出版工作台同一实现、四协议、同一存储键及凭据拒绝回归通过');

const {probeModel,runCapabilityChallenge,createVisionProbe,describeModelProbe}=await import('../cloudflare-rh/src/latex-ai-capability.mjs');
const fixtures=[
 ['openai','https://api.example.com/v1/chat/completions','max_tokens',r=>({model:'m',choices:[{finish_reason:'stop',message:{content:r}}]})],
 ['responses','https://api.example.com/v1/responses','max_output_tokens',r=>({model:'m',status:'completed',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:r}]}]})],
 ['anthropic','https://api.example.com/v1/messages','max_tokens',r=>({model:'m',stop_reason:'end_turn',content:[{type:'text',text:r}]})],
 ['gemini','https://api.example.com/v1beta/models/','generationConfig',r=>({modelVersion:'m',candidates:[{finishReason:'STOP',content:{parts:[{text:r}]}}]})]
];
for(const [protocol,endpoint,field,reply] of fixtures){
 let calls=0;
 const result=await probeModel({protocol,endpoint,model:'m',key:'fixture-key',challenge:()=> 'abcdef123456',fetcher:async(url,opts)=>{
  calls++;assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  const body=JSON.parse(opts.body);assert.equal(field==='generationConfig'?body[field].maxOutputTokens:body[field],256);
  assert.ok(opts.body.includes('RHMath-abcdef123456'));assert.ok(!opts.body.includes('fixture-key'));return new Response(JSON.stringify(reply('RHMath-abcdef123456')));
 }});
 assert.equal(calls,1);assert.equal(result.challengePassed,true);assert.equal(result.identity,'match');assert.equal(result.outputTokensRequested,256);assert.ok(!JSON.stringify(result).includes('fixture-key'));
 const wrong=await probeModel({protocol,endpoint,model:'other',key:'fixture-key',challenge:()=> 'abcdef123456',fetcher:async()=>new Response(JSON.stringify(reply('wrong')))});
 assert.equal(wrong.challengePassed,false);assert.equal(wrong.identity,'different');
 assert.match(describeModelProbe(wrong),/未通过/);assert.match(describeModelProbe(wrong),/返回标识不同/);
}
let count=0;const config={protocol:'openai',endpoint:'https://api.example.com/v1/chat/completions',model:'m',key:'fixture-key'};
await assert.rejects(()=>probeModel({...config,fetcher:async()=>{count++;return new Response('',{status:429})}}),/HTTP 429/);assert.equal(count,1);
const aborted=new AbortController();aborted.abort();await assert.rejects(()=>probeModel({...config,signal:aborted.signal,fetcher:async()=>{throw Error('must not call')}}),e=>e.name==='AbortError');
const canvas={getContext:()=>({fillRect(){},fillText(code){assert.equal(code,'ABC123')}}),toDataURL:()=> 'data:image/png;base64,AAAA'};
const vision=createVisionProbe('ABC123',()=>canvas);assert.equal(canvas.width,320);assert.equal(canvas.height,110);
const tested=await runCapabilityChallenge(config,{kind:'vision',vision,request:async request=>{assert.equal(request.probeBudget,256);assert.equal(request.messages[1].content[1].image_url.url,vision.image);assert.ok(!JSON.stringify(request.messages).includes('ABC123'));request.onMetadata({model:'m'});return 'ABC123'}});
assert.equal(tested.challengePassed,true);assert.equal(tested.identity,'match');
console.log('出版与组卷复用模型挑战，四协议固定输出请求上限、标识不一致、无重试、取消及合成图片合同通过');

for(const [protocol,endpoint,field,reply] of fixtures){
 const r=await original.requestAiProject({protocol,endpoint,model:'m',key:'fixture',messages:[{role:'user',content:'plan'}],probeBudget:1024,fetcher:async(url,opts)=>{
  const b=JSON.parse(opts.body);assert.equal(field==='generationConfig'?b[field].maxOutputTokens:b[field],1024);return new Response(JSON.stringify(reply('{"taskIds":[]}')));
 }});
 assert.equal(r,'{"taskIds":[]}');
 assert.throws(()=>original.aiProtocolRequest({protocol,endpoint,model:'m',key:'fixture',messages:[{role:'user',content:'plan'}],probeBudget:1025}));
}
console.log('四协议规划请求1024输出Token上限合同通过');
