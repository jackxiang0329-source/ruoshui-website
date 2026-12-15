// Prevent a live Open Math database/API schema from being downgraded by a divergent branch.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url='https://rhmath.pages.dev/open-math-release.json';
const sha=/^[a-f0-9]{40}$/;
function schemaOf(v){
 if(!v||!sha.test(v.revision||'')||typeof v.openMathSchema!=='string'||!/^\d{4}$/.test(v.openMathSchema)||v.openMathSchema==='0000')throw Error('无效开放数学发布清单');
 return Number(v.openMathSchema);
}
export function comparePublicSchema(live,candidate){
 const deployed=schemaOf(live),next=schemaOf(candidate);
 return {liveRevision:live.revision,liveSchema:live.openMathSchema,candidateRevision:candidate.revision,candidateSchema:candidate.openMathSchema,compatible:next>=deployed};
}
export async function readPublicRelease(fetcher=fetch){
 let reader,response;
 try{
  response=await fetcher(url,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{'Accept-Encoding':'identity'},signal:AbortSignal.timeout(20000)});
  if(response.status!==200||response.url!==url||response.redirected||!response.body||response.headers.has('content-range')||response.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('公网发布清单不可核验');
  reader=response.body.getReader();let count=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>65536)throw Error('公网发布清单超限');chunks.push(Buffer.from(value))}
  const result=JSON.parse(Buffer.concat(chunks));schemaOf(result);return result;
 }finally{try{if(reader){await reader.cancel();reader.releaseLock()}else await response?.body?.cancel()}catch{}}
}
export async function verifyNoPublicSchemaDowngrade(candidate,fetcher=fetch){
 const result=comparePublicSchema(await readPublicRelease(fetcher),candidate);
 if(!result.compatible)throw Error('禁止生产开放数学 schema 降级：'+result.liveSchema+' -> '+result.candidateSchema);
 return result;
}
if(process.argv[2]==='--self-test'){
 const live={revision:'a'.repeat(40),openMathSchema:'0009'},candidate={revision:'b'.repeat(40),openMathSchema:'0006'};
 const fixture=async(_url,opts)=>{assert.equal(_url,url);assert.equal(opts.method,'GET');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');const res=new Response(JSON.stringify(live),{headers:{'content-type':'application/json'}});Object.defineProperty(res,'url',{value:url});return res};
 await assert.rejects(()=>verifyNoPublicSchemaDowngrade(candidate,fixture),/0009 -> 0006/);
 for(const next of ['0009','0010'])assert.equal((await verifyNoPublicSchemaDowngrade({...candidate,openMathSchema:next},fixture)).compatible,true);
 for(const bad of ['9','0000','-001',null,9])assert.throws(()=>comparePublicSchema({...live,openMathSchema:bad},candidate));
 await assert.rejects(()=>verifyNoPublicSchemaDowngrade(candidate,async()=>new Response('not found',{status:404})));
 await assert.rejects(()=>verifyNoPublicSchemaDowngrade(candidate,async()=>new Response(JSON.stringify(live),{headers:{'content-type':'application/json'}})));
 console.log('PASS: public schema downgrade, malformed identity, exact URL and successful equal/newer version (synthetic)');
}else if(process.argv[2]==='--observe-current-gap'){
 const result=comparePublicSchema(await readPublicRelease(),{revision:'169f71d74e943a07a827c2fc9881922adf4aff31',openMathSchema:'0006'});
 console.log(JSON.stringify({...result,scope:'public-schema-observation-only',remoteWriteAllowed:false}));
}else if(process.argv[2]==='--verify-production'){
 const candidate=JSON.parse(await readFile('dist-rh/open-math-release.json','utf8'));
 console.log(JSON.stringify(await verifyNoPublicSchemaDowngrade(candidate)));
}else throw Error('Expected --self-test, --observe-current-gap or --verify-production');
