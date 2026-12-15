import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../cloudflare-rh/src/worker.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base='https://rhmath.example';
const get=path=>new Request(base+path);
const post=(path,body,origin=base)=>new Request(base+path,{method:'POST',headers:{origin,'content-type':'application/json',cookie:'secret=hidden',authorization:'Bearer never-forward'},body:JSON.stringify(body)});
let seen=[];
const env={EXAM_SERVICE:{fetch:async req=>{seen.push(req);return new Response(JSON.stringify({ok:true,contract:'certified-practice-v1'}),{headers:{'content-type':'application/json','set-cookie':'private=secret'}})}}};
assert.equal((await worker.fetch(get('/api/exam/config'),{},{})).status,503);
assert.equal((await worker.fetch(get('/api/exam/admin/backup'),env,{})).status,404);
assert.equal((await worker.fetch(get('/api/exam/config?url=evil'),env,{})).status,400);
assert.equal((await worker.fetch(post('/api/exam/generate',{config:{}},'https://evil.example'),env,{})).status,403);
assert.equal((await worker.fetch(post('/api/exam/export',{config:{},digest:'bad',format:'pdf',solutions:false}),env,{})).status,400);
const config=await worker.fetch(get('/api/exam/config'),env,{});
assert.equal(config.status,200);assert.equal(config.headers.get('set-cookie'),null);
const g=await worker.fetch(post('/api/exam/generate',{config:{track:'physics'},paper:{secret:'do not pass'}}),env,{});
assert.equal(g.status,200);assert.equal(seen.length,2);
const req=seen[1];assert.equal(new URL(req.url).pathname,'/api/practice/generate');assert.equal(req.headers.get('cookie'),null);assert.equal(req.headers.get('authorization'),null);
assert.deepEqual(await req.json(),{config:{track:'physics'}});
assert.equal((await worker.fetch(post('/api/exam/generate',{config:{x:'x'.repeat(21000)}}),env,{})).status,413);
assert.equal((await worker.fetch(get('/api/exam/config'),{EXAM_SERVICE:{fetch:async()=>new Response('<html>',{headers:{'content-type':'text/html'}})}},{})).status,502);
for(const p of ['cloudflare-rh/public/research-hub.html','scripts/rhmath-research-hub.mjs','cloudflare-rh/public/exam/index.html'])assert.ok(read(p).includes('/exam-live/'));
assert.ok(read('cloudflare-rh/public/_headers').includes('/exam-live/*'));
console.log('正式组卷服务隔离、路由白名单、跨站、凭据剥离及请求限制回归通过');

import {slotsOf,matches,makePins,verifyPaper,replacementConfig} from '../cloudflare-rh/public/exam-live/basket.js';
const sc={track:'physics',seed:'x',difficultyMin:3,difficultyMax:5,groups:[{subject:'physics',kind:'solution',count:2,points:10,topic:'力学'}],topics:[]};
const item={id:'A',subject:'physics',kind:'solution',points:10,difficulty:4,topic:'力学',certificationId:1,contentSha256:'a'.repeat(64)};
const pin=makePins(sc,[{slot:1,item}]);assert.equal(pin[0].id,'A');assert.throws(()=>makePins(sc,[{slot:2,item:{...item,difficulty:1}}]));assert.throws(()=>makePins(sc,[{slot:1,item},{slot:2,item}]));
const data={ok:true,paper:{track:'physics',total:20,certifiedOnly:true,strictRubric:true,excludeSimilar:true,practice_digest:'c'.repeat(64),report:{quality:{error_count:0}},questions:[{...item,number:1,rubric_status:'complete'},{...item,id:'B',number:2,rubric_status:'complete'}],certification_manifest:{version:1,entries:[{question_id:'A',question_number:1,slot_points:10,certification_id:1,content_sha256:'a'.repeat(64)},{question_id:'B',question_number:2,slot_points:10,certification_id:2,content_sha256:'b'.repeat(64)}]}}};
assert.equal(verifyPaper(data,{...sc,pins:pin}).length,2);assert.throws(()=>verifyPaper(data,{...sc,pins:[{...pin[0],certificationId:2}]}));
const swap=replacementConfig({config:sc,paper:data.paper},1,'new');assert.deepEqual(swap.excludeQuestionIds,['A']);assert.equal(swap.pins[0].id,'B');assert.equal(swap.pins[0].slot,2);
const search=await worker.fetch(post('/api/exam/search',{config:{track:'physics',q:'力学'},answer:'private'}),env,{});assert.equal(search.status,200);const forwarded=seen.at(-1);assert.equal(new URL(forwarded.url).pathname,'/api/practice/search');assert.deepEqual(await forwarded.json(),{config:{track:'physics',q:'力学'}});assert.equal(forwarded.headers.get('authorization'),null);
assert.equal((await worker.fetch(post('/api/exam/search',{config:{}},'https://evil.example'),env,{})).status,403);
console.log('认证检索网关、题篮、版本锁定与单题换题契约通过');

import {fullPinConfig,swapPositions,captureReference,readReferences} from '../cloudflare-rh/public/exam-live/revisions.js';
const savedConfig={...sc,duration:90,knowledgeCodes:[]},cur={config:savedConfig,paper:data.paper};
const reordered=swapPositions(cur,1,2,'new');assert.deepEqual(reordered.pins.map(x=>x.id),['B','A']);
assert.throws(()=>fullPinConfig(cur,[1,1],'new'));
const incompatible={...cur,config:{...savedConfig,groups:[{...sc.groups[0],count:1,topic:'力学'},{...sc.groups[0],count:1,topic:'热学'}]}};
assert.throws(()=>swapPositions(incompatible,1,2,'new'));
const ref=captureReference(cur,{id:'ref-1',name:'测试卷',createdAt:'2026-12-06T00:00:00Z',favorite:true});
assert.deepEqual(readReferences(JSON.stringify([ref])),[ref]);assert.equal(ref.config.pins.length,2);assert.equal('questions' in ref,false);assert.equal('answer' in ref.config.pins[0],false);assert.throws(()=>readReferences(JSON.stringify([ref,ref])));assert.throws(()=>readReferences(JSON.stringify([{...ref,config:{...ref.config,pins:[]}}])));
console.log('认证卷排序、版本引用、收藏与回滚合同通过');

import {publicationReference} from '../cloudflare-rh/public/exam-live/revisions.js';
const publishRef=publicationReference(cur);assert.equal(publishRef.schema,'rhmath-teaching-publication-v1');assert.equal(publishRef.digest,data.paper.practice_digest);assert.equal('paper' in publishRef,false);assert.equal('questions' in publishRef,false);assert.equal('key' in publicationReference({...cur,config:{...cur.config,key:'secret'}}).config,false);
assert.throws(()=>publicationReference({...cur,paper:{...cur.paper,total:999}}));
console.log('教学考试发布配置白名单、摘要及认证校验通过');

 // Worker-level routing regression: outer gate must run before service dispatch.
 {
 const before=seen.length,ip={'CF-Connecting-IP':'192.0.2.1'};
 const limited={...env,RUOSHUI_API_GATE:'1',RUOSHUI_WRITE_LIMITER:{limit:async()=>({success:false})}};
 const blocked=await worker.fetch(new Request(base+'/api/exam/generate',{method:'POST',headers:{...ip,origin:base,'content-type':'application/json'},body:'{"config":{}}'}),limited,{});
 assert.equal(blocked.status,429);assert.equal(seen.length,before);assert.equal(blocked.headers.get('Retry-After'),'60');
 const missing=await worker.fetch(new Request(base+'/api/health',{headers:ip}),{RUOSHUI_API_GATE:'1'},{});
 assert.equal(missing.status,503);
 const allowed=await worker.fetch(new Request(base+'/api/health',{headers:ip}),{RUOSHUI_API_GATE:'1',RUOSHUI_READ_LIMITER:{limit:async()=>({success:true})}},{});
 assert.equal(allowed.status,200);assert.equal((await allowed.json()).ok,true);
 }

// Malformed bodies must not reach the service binding.
{
 const before=seen.length;
 for(const [body,headers,expected] of [['{"config":[]}',{},400],['{"config":{}}',{'content-type':'application/jsonp'},415],['{"config":{}}',{'content-encoding':'gzip'},415],['{"config":{}}',{'content-length':'bad'},413]]){
  const response=await worker.fetch(new Request(base+'/api/exam/generate',{method:'POST',headers:{origin:base,'content-type':'application/json',...headers},body}),env,{});
  assert.equal(response.status,expected);
 }
 assert.equal(seen.length,before);
}
