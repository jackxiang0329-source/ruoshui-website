import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {mediaGateway} from '../cloudflare-rh/src/media-gateway.mjs';
const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./deploy/cobalt/media-budget.sql',import.meta.url),'utf8'));
const db={prepare(query){const stmt=sql.prepare(query);return {bind(...args){return {first:async()=>stmt.get(Object.fromEntries(args.map((v,i)=>['?'+(i+1),v])))??null}},first:async()=>stmt.get()??null}}};
const origin='https://rhmath.pages.dev',access='example-test-only-access-token',base='https://media.example.org/';
const env={COBALT_API_URL:base,COBALT_API_KEY:'f87e95ae-3d4e-4abc-8d0e-f51d517f7a1a',RHMATH_MEDIA_ACCESS_TOKEN:access,RHMATH_MEDIA_BUDGET_DB:db};
const request=(path='resolve',token=access,url='https://youtube.com/watch?v=example')=>new Request(origin+'/api/media/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-RHMath-Media-Access':token},body:JSON.stringify({url})});
let calls=0;const fetcher=async(url,opts)=>{calls++;assert.equal(url,base);return opts.method==='GET'?Response.json({cobalt:{version:'test',services:['youtube']}}):Response.json({status:'redirect',url:'https://cdn.example.org/a.mp4'})};
const count=()=>sql.prepare('SELECT day_count FROM rhmath_media_budget WHERE id=1').get().day_count;
const savedNow=Date.now;let clock=86400000*20000+1234;Date.now=()=>clock;
try{
 assert.equal((await mediaGateway(request(),{...env,RHMATH_MEDIA_BUDGET_DB:undefined},fetcher)).status,503);
 assert.equal((await mediaGateway(request('resolve','invalid'),env,fetcher)).status,401);
 assert.equal((await mediaGateway(request('resolve',access,'https://evil.org/'),env,fetcher)).status,400);
 assert.equal(count(),0);assert.equal(calls,0);
 const results=await Promise.all(Array.from({length:25},(_,i)=>mediaGateway(request(i%2?'probe':'resolve'),env,fetcher)));
 assert.equal(results.filter(x=>x.status===200).length,10);assert.equal(results.filter(x=>x.status===429).length,15);assert.equal(calls,10);assert.equal(count(),10);
 const denied=results.find(x=>x.status===429);assert.equal(denied.headers.get('Retry-After'),'59');assert.equal((await denied.json()).retryAfter,59);
 clock+=60000;assert.equal((await mediaGateway(request(),env,async()=>{calls++;throw Error('offline')})).status,502);assert.equal(count(),11);
 const broken={...env,RHMATH_MEDIA_BUDGET_DB:{prepare(){throw Error('database unavailable')}}};
 assert.equal((await mediaGateway(request('probe'),broken,fetcher)).status,503);assert.equal(calls,11);
 sql.exec('DELETE FROM rhmath_media_budget');assert.equal((await mediaGateway(request(),env,fetcher)).status,503);assert.equal(calls,11);
 console.log('真实网关 + SQLite + 模拟上游：鉴权和输入先于计数、解析/探测共享预算、429、上游失败计费、数据库故障拒绝通过');
}finally{Date.now=savedNow;sql.close()}
