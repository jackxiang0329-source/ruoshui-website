import assert from 'node:assert/strict';
import {mediaGateway,retryAfterSeconds} from '../cloudflare-rh/src/media-gateway.mjs';
const now=Date.UTC(2026,11,9,0,0,0),future=new Date(now+45000).toUTCString();
for(const [input,expected] of [['45',45],['00045',45],['0',1],['999999',99999],['9'.repeat(400),99999],[future,45],[new Date(now-1000).toUTCString(),1],[new Date(now+200000000).toUTCString(),99999],[null,30],['',30],['-1',30],['1.5',30],['tomorrow',30],['2026-12-09',30],['Thu, 09 Dec 2026 00:00:45 GMT',30]])assert.equal(retryAfterSeconds(input,now),expected,String(input));
const origin='https://rhmath.pages.dev',access='example-test-only-access-token';
let charges=0,calls=0;
const env={COBALT_API_URL:'https://media.example.org/',COBALT_API_KEY:'f87e95ae-3d4e-4abc-8d0e-f51d517f7a1a',RHMATH_MEDIA_ACCESS_TOKEN:access,RHMATH_MEDIA_BUDGET_DB:{prepare(){return {bind(){return {first:async()=>{charges++;return {minute_count:1,day_count:1}}}}}}}};
const request=path=>new Request(origin+'/api/media/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-RHMath-Media-Access':access},body:JSON.stringify({url:'https://youtube.com/watch?v=sample'})});
const savedNow=Date.now;Date.now=()=>now;
try{
 for(const path of ['probe','resolve'])for(const [value,expected] of [['12',12],[future,45],[null,30],['bad',30],['0',1],['999999',99999]]){
  let cancelled=false;
  const response=await mediaGateway(request(path),env,async()=>{
   calls++;return new Response(new ReadableStream({cancel(){cancelled=true}}),{status:429,headers:value===null?{}:{'Retry-After':value}});
  });
  assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),String(expected));assert.equal((await response.json()).retryAfter,expected);assert.equal(cancelled,true);
 }
 assert.equal(calls,12);assert.equal(charges,12);
 const nonLimit=await mediaGateway(request('probe'),env,async()=>new Response(null,{status:500}));assert.equal(nonLimit.status,502);
 console.log('上游限流：15 项时间格式/边界、解析及探测 12 次真实网关模拟、响应头与正文一致、上游流取消通过');
}finally{Date.now=savedNow}
