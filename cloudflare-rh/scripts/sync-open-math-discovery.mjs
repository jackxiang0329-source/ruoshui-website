// Independent discovery from the documented Stack Exchange API. IDs/times only.
import assert from "node:assert/strict";
import {parseArgs} from "node:util";
async function collect(fetchPage,prior,now,start){
 let from=prior===null?now-86400:Math.max(start,prior-60),to=Math.min(now-120,from+21600);
 if(prior!==null&&to<=prior)return null;
 for(let attempt=0;attempt<9;attempt++){
  const d=await fetchPage(from,to);
  if(!d||d.error_id||!Array.isArray(d.items)||typeof d.has_more!=="boolean"||!Number.isSafeInteger(d.quota_remaining))throw Error("Invalid source response");
  if(d.backoff!==undefined){if(!Number.isSafeInteger(d.backoff)||d.backoff<0)throw Error("Invalid backoff");return {deferred:true,backoff:d.backoff}}
  if(d.has_more||d.items.length>80){if(to-from<=120)throw Error("Source window too dense; cursor unchanged");to=from+Math.floor((to-from)/2);if(prior!==null&&to<=prior)throw Error("Cannot advance cursor safely");continue}
  const seen=new Set(),rows=d.items.map(x=>{if(!Number.isSafeInteger(x.question_id)||x.question_id<1||x.question_id>9999999999||!Number.isSafeInteger(x.creation_date)||!Number.isSafeInteger(x.last_activity_date)||x.creation_date<0||x.creation_date>x.last_activity_date||x.last_activity_date<from||x.last_activity_date>to||seen.has(x.question_id))throw Error("Invalid source identifier or timestamps");seen.add(x.question_id);return{id:String(x.question_id),created:x.creation_date,activity:x.last_activity_date}});
  return {source:"mo",prior,from,to,rows};
 }
 throw Error("Source window not complete; cursor unchanged")
}
const {values:o}=parseArgs({options:{"self-test":{type:"boolean"},"execute":{type:"boolean"}}});
if(o["self-test"]){const now=2000000000;const a=await collect(async(f,t)=>({has_more:false,quota_remaining:100,items:[{question_id:123,creation_date:f-1,last_activity_date:t}]}),null,now,null);assert.equal(a.rows[0].id,"123");let n=0;const b=await collect(async()=>({has_more:++n===1,quota_remaining:100,items:[]}),now-3600,now,now-86400);assert.equal(n,2);assert.ok(b.to>b.prior);assert.equal((await collect(async()=>({has_more:true,quota_remaining:1,items:[],backoff:120}),null,now,null)).deferred,true);await assert.rejects(()=>collect(async(f,t)=>({has_more:false,quota_remaining:1,items:[{question_id:1,creation_date:f,last_activity_date:t+1}]}),null,now,null));console.log("Discovery cursor, adaptive window, backoff and invalid timestamp fixtures passed");process.exit(0)}
if(!o.execute){console.log("Dry run; use --execute with authorized OM_ADMIN_TOKEN. No network requests.");process.exit(0)}
const token=process.env.OM_ADMIN_TOKEN;assert.ok(token&&token.length>=16,"Administrator token required");
const origin=new URL(process.env.OM_SERVICE_ORIGIN||"https://rhmath.pages.dev");assert.ok(origin.protocol==="https:"&&!origin.username&&!origin.password&&origin.pathname==="/"&&!origin.search&&!origin.hash);
async function api(path,body){const r=await fetch(new URL("/api/open-math/local/"+path,origin),{method:body?"POST":"GET",headers:body?{Authorization:"Bearer "+token,"Content-Type":"application/json"}:{},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error("Local API "+path+" HTTP "+r.status);return r.json()}
const health=await api("health");assert.equal(health.schema,"0009");assert.equal(health.ok,true);
const now=Math.floor(Date.now()/1000),deadline=Date.now()+300000;
let windows=0,accepted=0;
while(windows<6&&Date.now()<deadline){
 const current=await api("source-discovery?limit=1"),prior=current.cursor?.through_at??null;
 if(current.backoff_until>Math.floor(Date.now()/1000)){console.log(JSON.stringify({state:"backoff-active",windows,accepted,until:current.backoff_until}));break}
 const pack=await collect(async(from,to)=>{if(Date.now()>=deadline)throw Error("Time budget exhausted; cursor unchanged");const u=new URL("https://api.stackexchange.com/2.3/questions");u.search=new URLSearchParams({site:"mathoverflow.net",order:"asc",sort:"activity",min:String(from),max:String(to),pagesize:"80",page:"1",filter:"default"});const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error("Source HTTP "+r.status+"; cursor unchanged");return r.json()},prior,now,current.cursor?.start_at??null);
 if(!pack){console.log(JSON.stringify({state:"up-to-date",windows,accepted}));break}
 if(pack.deferred){await api("admin/source-backoff",{source:"mo",seconds:pack.backoff});console.log(JSON.stringify({state:"deferred",windows,accepted,backoff:pack.backoff}));break}
 const result=await api("admin/source-ingest",pack);windows++;accepted+=result.accepted;console.log(JSON.stringify({state:"synced-window",windows,accepted,through_at:result.through_at}));if(result.through_at>=now-120)break;
}
