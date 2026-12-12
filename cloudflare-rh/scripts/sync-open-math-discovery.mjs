// Independent discovery from the documented Stack Exchange API. IDs/times only.
import assert from "node:assert/strict";
import {parseArgs} from "node:util";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
export async function collect(fetchPage,prior,now,start){
 if(!Number.isSafeInteger(now)||now<86400||!(prior===null&&start===null||Number.isSafeInteger(prior)&&Number.isSafeInteger(start)&&start>=0&&prior>=start&&prior<=now))throw Error('Invalid source cursor');
 let from=prior===null?now-86400:Math.max(start,prior-60),to=Math.min(now-120,from+21600);
 if(prior!==null&&to<=prior)return null;
 for(let attempt=0;attempt<9;attempt++){
  const d=await fetchPage(from,to);
  if(!d||d.error_id||!Array.isArray(d.items)||typeof d.has_more!=="boolean"||!Number.isSafeInteger(d.quota_remaining)||d.quota_remaining<0)throw Error("Invalid source response");
  if(d.backoff!==undefined){if(!Number.isSafeInteger(d.backoff)||d.backoff<0||d.backoff>30*86400)throw Error("Invalid backoff");return {deferred:true,backoff:d.backoff}}
  if(d.quota_remaining===0)return {deferred:true,backoff:3600};
  if(d.has_more||d.items.length>80){if(to-from<=120)throw Error("Source window too dense; cursor unchanged");to=from+Math.floor((to-from)/2);if(prior!==null&&to<=prior)throw Error("Cannot advance cursor safely");continue}
  const seen=new Set(),rows=d.items.map(x=>{if(!Number.isSafeInteger(x.question_id)||x.question_id<1||x.question_id>9999999999||!Number.isSafeInteger(x.creation_date)||!Number.isSafeInteger(x.last_activity_date)||x.creation_date<0||x.creation_date>x.last_activity_date||x.last_activity_date<from||x.last_activity_date>to||seen.has(x.question_id))throw Error("Invalid source identifier or timestamps");seen.add(x.question_id);return{id:String(x.question_id),created:x.creation_date,activity:x.last_activity_date}});
  return {source:"mo",prior,from,to,rows};
 }
 throw Error("Source window not complete; cursor unchanged")
}

// Preserve the original bounded adaptive windows. Inject API and clock for actual
// Worker/SQLite integration tests; no external calls are made by importing.
export async function syncDiscovery(api,fetchPage,{clock=Date.now,maxWindows=6,log=()=>{}}={}){
 assert.ok(Number.isInteger(maxWindows)&&maxWindows>=1&&maxWindows<=6);
 const health=await api("health");assert.ok(health?.schema==="0009"&&health.ok===true&&health.storage===true,"Production research schema not ready");
 const now=Math.floor(clock()/1000),deadline=clock()+300000;
 let windows=0,accepted=0;
 const finish=(state,extra={})=>{const row={state,windows,accepted,...extra};log(row);return row};
 while(windows<maxWindows&&clock()<deadline){
  const current=await api("source-discovery?limit=1");
  if(!current||!Number.isSafeInteger(current.backoff_until)||current.backoff_until<0||!(current.cursor===null||current.cursor&&Number.isSafeInteger(current.cursor.start_at)&&Number.isSafeInteger(current.cursor.through_at)))throw Error("Invalid service cursor");
  const prior=current.cursor?.through_at??null;
  if(current.backoff_until>Math.floor(clock()/1000))return finish("backoff-active",{until:current.backoff_until});
  const pack=await collect(async(from,to)=>{if(clock()>=deadline)throw Error("Time budget exhausted; cursor unchanged");return fetchPage(from,to)},prior,now,current.cursor?.start_at??null);
  if(!pack)return finish("up-to-date");
  if(pack.deferred){const receipt=await api("admin/source-backoff",{source:"mo",seconds:pack.backoff});if(receipt?.ok!==true)throw Error("Backoff receipt not confirmed");return finish("deferred",{backoff:pack.backoff})}
  if(clock()>=deadline)throw Error("Time budget exhausted before ingest");
  const result=await api("admin/source-ingest",pack);
  if(result?.accepted!==pack.rows.length||result.through_at!==pack.to)throw Error("Ingest receipt mismatch; stop without automatic retry");
  windows++;accepted+=result.accepted;log({state:"synced-window",windows,accepted,through_at:result.through_at});
  if(result.through_at>=now-120)return finish("up-to-date");
 }
 return finish("budget-complete");
}
export function productionOrigin(value="https://rhmath.pages.dev"){
 if(value!=="https://rhmath.pages.dev"&&value!=="https://rhmath.pages.dev/")throw Error("Only exact existing production origin is allowed");
 return new URL(value);
}
async function selfTest(){
 const now=2000000000,source=(f,t)=>({has_more:false,quota_remaining:100,items:[{question_id:123,creation_date:f-1,last_activity_date:t}]});
 const a=await collect(async(f,t)=>source(f,t),null,now,null);assert.equal(a.rows[0].id,"123");
 let n=0;const b=await collect(async()=>({has_more:++n===1,quota_remaining:100,items:[]}),now-3600,now,now-86400);assert.equal(n,2);assert.ok(b.to>b.prior);
 assert.equal((await collect(async()=>({has_more:true,quota_remaining:1,items:[],backoff:120}),null,now,null)).backoff,120);
 assert.equal((await collect(async()=>({has_more:false,quota_remaining:0,items:[]}),null,now,null)).deferred,true);
 await assert.rejects(()=>collect(async(f,t)=>({has_more:false,quota_remaining:1,items:[{question_id:1,creation_date:f,last_activity_date:t+1}]}),null,now,null));
 await assert.rejects(()=>collect(async()=>({has_more:true,quota_remaining:100,items:[]}),null,now,null),/dense|complete/);
 await assert.rejects(()=>collect(async()=>({has_more:false,quota_remaining:1,items:[],backoff:99999999}),null,now,null));
 await assert.rejects(()=>collect(async(f,t)=>source(f,t),now-20,now,now));
 for(const value of ["https://other.example","https://rhmath.pages.dev.evil.example","https://rhmath.pages.dev/path","http://rhmath.pages.dev","https://user@rhmath.pages.dev","https://rhmath.pages.dev?x=1"])assert.throws(()=>productionOrigin(value));
 assert.equal(productionOrigin().origin,"https://rhmath.pages.dev");
 const calls=[],api=async(path,body)=>{calls.push({path,body});if(path==="health")return {schema:"0009",ok:true,storage:true};if(path.startsWith("source-discovery"))return {cursor:null,backoff_until:0};if(path==="admin/source-ingest")return {accepted:body.rows.length,through_at:body.to+1};throw Error("unexpected call")};
 await assert.rejects(()=>syncDiscovery(api,async(f,t)=>source(f,t),{clock:()=>now*1000}),/receipt mismatch/);
 assert.equal(calls.filter(x=>x.path==="admin/source-ingest").length,1);
 await assert.rejects(()=>syncDiscovery(async()=>({ok:true,schema:"0006",storage:true}),async()=>{throw Error("unexpected source call")}),/schema not ready/);
 console.log("PASS source discovery adaptive windows, quota/backoff, origin, cursor and receipt rejection; no external calls");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const {values:o}=parseArgs({options:{"self-test":{type:"boolean"},"execute":{type:"boolean"}}});
 if(o["self-test"]&&o.execute)throw Error("Choose self-test or execute");
 if(o["self-test"])await selfTest();
 else if(!o.execute)console.log("Dry run: no network requests or writes.");
 else{
  const origin=productionOrigin(process.env.OM_SERVICE_ORIGIN);
  const token=process.env.OM_ADMIN_TOKEN;assert.ok(token&&token.length>=16,"Administrator token required");
  assert.equal(process.env.OM_SOURCE_DISCOVERY_CONFIRM,"rhmath.pages.dev:0009","Explicit production source discovery confirmation required");
  async function api(path,body){
   const r=await fetch(new URL("/api/open-math/local/"+path,origin),{method:body===undefined?"GET":"POST",headers:body===undefined?{}:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(25000)});
   if(!r.ok)throw Error("Local API "+path.split("?")[0]+" HTTP "+r.status);return r.json()
  }
  const fetchPage=async(from,to)=>{const u=new URL("https://api.stackexchange.com/2.3/questions");u.search=new URLSearchParams({site:"mathoverflow.net",order:"asc",sort:"activity",min:String(from),max:String(to),pagesize:"80",page:"1",filter:"default"});const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error("Source HTTP "+r.status+"; cursor unchanged");return r.json()};
  await syncDiscovery(api,fetchPage,{log:row=>console.log(JSON.stringify(row))});
 }
}
