// Read-only production smoke test. No credentials, no research submissions, no upstream requests.
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:v}=parseArgs({options:{origin:{type:"string",default:"https://rhmath.pages.dev"},revision:{type:"string"},schema:{type:"string",default:"0009"},"self-test":{type:"boolean",default:false}}});
async function inspect(fetcher,origin,expected,schema){
 const checks=[
  {name:"发布版本",path:"/open-math-release.json",status:200,check:d=>/^[a-f0-9]{40}$/.test(d.revision||"")&&(!expected||d.revision===expected)&&d.openMathSchema===schema},
  {name:"独立数据库",path:"/api/open-math/local/health",status:200,check:d=>d.ok===true&&d.storage===true&&d.schema===schema},
  {name:"本站数学目录",path:"/api/open-math/local/target-catalog",status:200,check:d=>Array.isArray(d.items)&&d.items.length>0},
  {name:"独立看板",path:"/api/open-math/local/dashboard?limit=1",status:200,check:d=>d.scope==="local-only"&&Number.isInteger(d.counts?.total)&&Array.isArray(d.events)},
  {name:"增量来源",path:"/api/open-math/local/source-discovery?limit=1",status:200,check:d=>d.source==="MathOverflow"&&Array.isArray(d.items)&&Number.isInteger(d.total)},
  {name:"研究任务",path:"/api/open-math/local/tasks?limit=1",status:200,check:d=>Array.isArray(d.items)},
  {name:"研究活动",path:"/api/open-math/local/events?limit=1",status:200,check:d=>Array.isArray(d.items)},
  {name:"核验档案",path:"/api/open-math/local/verification-archive?limit=1",status:200,check:d=>Array.isArray(d.items)&&Number.isInteger(d.total)},
  {name:"协作认证保护",path:"/api/open-math/local/collaboration?limit=1",status:401,check:d=>typeof d.error==="string"},
  {name:"自动队列认证保护",path:"/api/open-math/local/research-queue?limit=1",status:401,check:d=>typeof d.error==="string"},
  {name:"通知认证保护",path:"/api/open-math/local/notifications?limit=1",status:401,check:d=>typeof d.error==="string"},
  {name:"关注认证保护",path:"/api/open-math/local/follows",status:401,check:d=>typeof d.error==="string"},
  {name:"管理认证保护",path:"/api/open-math/local/admin/discussion?limit=1",status:401,check:d=>typeof d.error==="string"}
 ];
 const results=[];for(const x of checks){try{const r=await fetcher(new URL(x.path,origin),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});let d;try{d=await r.json()}catch{results.push({name:x.name,http:r.status,pass:false,reason:"非 JSON 响应"});continue}const pass=r.status===x.status&&x.check(d);results.push({name:x.name,http:r.status,pass,...(pass?{}:{reason:String(d.reason||d.error||"版本或响应结构不符").slice(0,160)})})}catch(e){results.push({name:x.name,pass:false,reason:String(e.message).slice(0,160)})}}
 return {origin:origin.origin,scope:"只读线上门禁，不替代写入协作、真实模型和 Lean 的端到端验收",pass:results.every(x=>x.pass),results};
}
if(v["self-test"]){const origin=new URL("https://example.test"),rev="a".repeat(40);const mock=async u=>{const p=u.pathname;if(p.endsWith("release.json"))return Response.json({revision:rev,openMathSchema:"0009"});if(p.endsWith("health"))return Response.json({ok:true,storage:true,schema:"0009"});if(p.endsWith("dashboard"))return Response.json({scope:"local-only",counts:{total:0},events:[]});if(p.endsWith("source-discovery"))return Response.json({source:"MathOverflow",items:[],total:0});if(p.endsWith("target-catalog"))return Response.json({items:[{id:"fixture"}]});if(p.endsWith("collaboration")||p.endsWith("research-queue")||p.endsWith("notifications")||p.endsWith("follows")||p.includes("/admin/"))return Response.json({error:"需要令牌"},{status:401});return Response.json({items:[],total:0})};assert.equal((await inspect(mock,origin,rev,"0009")).pass,true);assert.equal((await inspect(mock,origin,"b".repeat(40),"0009")).pass,false);const failed=await inspect(async u=>u.pathname.endsWith("health")?Response.json({reason:"未绑定 D1"},{status:503}):mock(u),origin,rev,"0009");assert.equal(failed.pass,false);assert.equal(failed.results.find(x=>x.name==="独立数据库").reason,"未绑定 D1");console.log("Production smoke mock fixtures passed");process.exit(0)}
const origin=new URL(v.origin);assert.ok(origin.protocol==="https:"&&!origin.username&&!origin.password&&origin.pathname==="/"&&!origin.search&&!origin.hash);if(v.revision)assert.match(v.revision,/^[a-f0-9]{40}$/);assert.match(v.schema,/^\d{4}$/);
const report=await inspect(fetch,origin,v.revision,v.schema);console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
