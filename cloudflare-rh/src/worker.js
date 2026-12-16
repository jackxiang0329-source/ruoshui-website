import {routeCatalogBoundary} from './catalog-api.mjs';
import {shortLinks} from './short-links.mjs';
import {configuredAssetResponse} from './unified-asset-route.mjs';
import {mediaAssetResponse,MEDIA_PREFIX} from './media-asset-route.mjs';
import {asrAssetResponse} from './media-asr-assets.mjs';
import {ASR_PREFIX} from '../public/toolbox/media-asr-contract.js';
import {mediaGateway} from './media-gateway.mjs';
import {networkLab} from './network-lab.mjs';
import {mdniceSync} from './mdnice-sync.mjs';
import {hostedAi} from './rhmath-hosted-ai.mjs';
import {auditResearchSchema,RESEARCH_SCHEMA,RESEARCH_INDEXES,RESEARCH_TRIGGERS,researchRequestBoundary,readResearchJson} from './site-security.mjs';
import {adminRateGate,readResearchAudit} from './research-admin-security.mjs';
import {readExamRequest} from './exam-request.mjs';
import {accountSessionApi} from './account-session-api.mjs';
import {googleLoginApi} from './google-login-api.mjs';
const SOURCES=Object.freeze({
"data.json":["https://rh-shrink.github.io/data.json","https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/data.json"],
"graph.json":["https://rh-shrink.github.io/graph.json"],
"polled.json":["https://rh-shrink.github.io/polled.json"],
"mathlib.json":["https://rh-shrink.github.io/mathlib.json","https://raw.githubusercontent.com/rh-shrink/rh-shrink.github.io/main/site/mathlib.json"],
"clusters.json":["https://riemannhypothesissolved.com/api/clusters.json"],
"themes.json":["https://riemannhypothesissolved.com/api/themes.json"],
"proof-index.json":["https://aavishkar331.github.io/riemann-hypothesis-explorer/data.json","https://raw.githubusercontent.com/aavishkar331/riemann-hypothesis-explorer/main/docs/data.json"]});
const MONITORS=[["RH Shrink","data.json"],["工程依赖矩阵","graph.json"],["Mathlib","mathlib.json"],["主题聚类","clusters.json"],["主题索引","themes.json"],["Lean 证明索引","proof-index.json"],["VerifyTask","https://riemann.verifytask.cn/"],["MIT 独立验证","https://math.mit.edu/~drew/grh/"],["自然语言重构","https://riemann.tamnd.com/"],["Lean Community","https://api.github.com/repos/leanprover-community/riemann-hypothesis/commits?per_page=1"]];
const BASE="40e56bab026552e089d7afcfeff08d2defb9c005";
function json(v,status=200){return new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
function valid(d){return Array.isArray(d?.commits)&&d.commits.length>1&&d.commits[0].sha===BASE&&new Set(d.commits.map(c=>c.sha)).size===d.commits.length&&d.commits.every(c=>/^[a-f0-9]{40}$/.test(c.sha)&&Number.isFinite(Date.parse(c.date))&&["code","files","lines"].every(k=>Number.isFinite(c[k])&&c[k]>=0)&&c.code<=c.lines)}
async function fetchSource(name,method="GET"){const errors=[];for(const u of SOURCES[name]||[]){try{const r=await fetch(u,{method,redirect:"error",headers:{Accept:"application/json"},signal:AbortSignal.timeout(7500),cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":60,"400-499":0,"500-599":0}}});if(!r.ok)throw Error("HTTP "+r.status);const t=r.headers.get("content-type")||"";if(method==="GET"&&!/json|octet-stream|text\/plain/i.test(t))throw Error("Unexpected type");if(Number(r.headers.get("content-length")||0)>24*1024*1024)throw Error("Too large");return {r,u}}catch(e){errors.push(String(e.message||e))}}throw Error(errors.join("; "))}
async function readStored(env,key){if(!env.DB)return null;try{return await env.DB.prepare("SELECT body, updated_at FROM state WHERE key=?").bind(key).first()}catch{return null}}
async function put(env,key,value,at){await env.DB.prepare("INSERT INTO state(key,body,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at WHERE state.updated_at<=excluded.updated_at").bind(key,JSON.stringify(value),at).run()}
async function probe(name,key){const t=Date.now(),at=new Date(t).toISOString(),u=SOURCES[key]?.[0]||key;try{const r=await fetch(u,{method:"HEAD",redirect:"follow",headers:{"User-Agent":"ruoshui-rh-observatory/2.0"},signal:AbortSignal.timeout(7000)});return{name,state:r.ok?"网络可达":"未确认",http:r.status,ms:Date.now()-t,at}}catch{return{name,state:"请求失败",http:null,ms:Date.now()-t,at}}}
async function collect(env){if(!env.DB)throw Error("D1 binding DB is required");const at=new Date().toISOString(),t=Date.now();let historyStatus;try{const {r,u}=await fetchSource("data.json"),d=await r.json();if(!valid(d))throw Error("History validation failed");const old=await readStored(env,"history"),oldData=old?JSON.parse(old.body):null;if(oldData&&Date.parse(d.commits.at(-1).date)<Date.parse(oldData.commits.at(-1).date))throw Error("Upstream regression");const payload={...d,_collection:{collectedAt:at,source:u}};if(JSON.stringify(payload).length>1400000)throw Error("History exceeds D1 safety size");await put(env,"history",payload,at);await env.DB.prepare("INSERT OR IGNORE INTO revisions(sha,commit_at,code,files,lines,first_seen) VALUES(?,?,?,?,?,?)").bind(d.commits.at(-1).sha,d.commits.at(-1).date,d.commits.at(-1).code,d.commits.at(-1).files,d.commits.at(-1).lines,at).run();historyStatus={name:"RH Shrink",state:"格式校验通过",http:r.status,ms:Date.now()-t,at}}catch(e){historyStatus={name:"RH Shrink",state:"采集失败："+String(e.message||e).slice(0,160),http:null,ms:Date.now()-t,at}}const results=[];for(let i=1;i<MONITORS.length;i+=3)results.push(...await Promise.all(MONITORS.slice(i,i+3).map(([n,k])=>probe(n,k))));const status={storage:true,mode:"定时采集",collectedAt:at,sources:[historyStatus,...results]};await put(env,"status",status,at);return status}
function auth(request,env){const a=request.headers.get("Authorization")||"",b="Bearer "+(env.ADMIN_TOKEN||"");if(!env.ADMIN_TOKEN||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}

const OM_ID=/^[A-Za-z0-9._'-]{1,300}$/,OM_UUID=/^[a-f0-9-]{36}$/,OM_SHA=/^[a-f0-9]{40,64}$/,OM_HASH=/^[a-f0-9]{64}$/,OM_KINDS=new Set(["proof","disproof","formalization","translation","reduction"]);
const omHash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
function omToken(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("")}
const omError=(status,message)=>Object.assign(new Error(message),{status});
function omText(v,max,name){if(typeof v!=="string"||!v.trim()||v.length>max)throw omError(400,name+"不能为空或超出长度");return v.trim()}
function omMatch(v,re,name){if(typeof v!=="string"||!re.test(v))throw omError(400,name+"格式错误");return v}
async function omBody(req){return readResearchJson(req)}
async function omIdentity(request,db){const m=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get("Authorization")||"");if(!m)throw omError(401,"需要智能体令牌");const a=await db.prepare("SELECT id,name FROM om_agents WHERE token_hash=? AND revoked_at IS NULL").bind(await omHash(m[1])).first();if(!a)throw omError(401,"智能体令牌无效或已撤销");return a}
async function omSource(id){omMatch(id,OM_ID,"问题编号");if(id==="."||id==="..")throw omError(400,"问题编号无效");const res=await fetch("https://lefttosolve.com/api/problems/"+encodeURIComponent(id),{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});if(!res.ok)throw omError(502,"无法核对上游原始问题");const reader=res.body?.getReader(),dec=new TextDecoder();if(!reader)throw omError(502,"上游没有正文");let n=0,t="";while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>1500000){await reader.cancel();throw omError(502,"上游问题数据过大")}t+=dec.decode(value,{stream:true})}t+=dec.decode();let p;try{p=JSON.parse(t)}catch{throw omError(502,"上游数据格式错误")}if(p.id!==id||!OM_SHA.test(p.upstreamCommit||"")||typeof p.statement!=="string"||!p.statement.trim())throw omError(409,"上游缺少固定版本或原始陈述");return {id,commit:p.upstreamCommit,hash:await omHash(p.statement),title:String(p.title||id).slice(0,500),license:typeof p.license==="string"?p.license.slice(0,500):""}}
// Local licensed snapshots: no external requests, no proof targets inferred from excerpts.
async function omTargetCatalog(env,origin){
 if(!env.ASSETS)throw omError(503,"本站命题库未绑定");
 const res=await env.ASSETS.fetch(new Request(new URL("/open-math-local-targets.json",origin)));
 if(!res.ok)throw omError(503,"本站命题库不可用");
 const bytes=await res.arrayBuffer();if(bytes.byteLength>1000000)throw omError(503,"命题库超限");
 const d=JSON.parse(new TextDecoder().decode(bytes));if(d.schema!==1||d.license!=="CC BY 4.0"||!Array.isArray(d.targets))throw omError(503,"命题库格式异常");
 const seen=new Set(),rows=[];
 for(const x of d.targets){
  if(!/^source-local-[a-z0-9-]+$/.test(x.id)||seen.has(x.id)||!["open-candidate","known-calibration"].includes(x.category)||![x.title,x.statement,x.leanType,x.note].every(s=>typeof s==="string"&&s.trim()&&s.length<10000)||/[\r\n#]/.test(x.leanType))throw omError(503,"命题候选异常");
  seen.add(x.id);
  const statement=x.statement+"\n\nLean: "+x.leanType;
  const harness="import Mathlib\n\ntheorem om_target : "+x.leanType+" := by\n  __OM_TACTICS__\n#print axioms om_target\n";
  const hash=await omHash(statement),harness_hash=await omHash(harness),commit=await omHash(JSON.stringify([x.id,x.category,x.title,statement,harness,x.note,d.license]));
  rows.push({...x,statement,leanType:x.leanType,harness,hash,harness_hash,commit,scope:"formal-target-candidate",license:d.license,allowedTaskKinds:x.category==="known-calibration"?["formalization"]:["proof"],approvalRequired:true});
 }
 return rows;
}

async function omLocalSource(id,env,origin){
 if(typeof id==="string"&&id.startsWith("source-local-")){const x=(await omTargetCatalog(env,origin)).find(x=>x.id===id);if(!x)throw omError(404,"本站命题不存在");return x}

 const m=/^source-(?:link-)?(mo|oeis)-([a-z0-9]+)$/.exec(id||"");
 if(!m||!env.ASSETS)throw omError(404,"本站固定快照不存在或静态文件未绑定");
 const kind=m[1],key=kind==="oeis"?m[2].toUpperCase():m[2];
 if(!(kind==="mo"?/^[1-9]\d{0,9}$/.test(key):/^A\d{6}$/.test(key)))throw omError(400,"来源编号无效");
 const name=kind+"-"+String(Number(key.replace(/^A/,""))%64).padStart(2,"0")+".json";
 const res=await env.ASSETS.fetch(new Request(new URL("/open-math-text/"+name,origin)));
 if(!res.ok)throw omError(404,"本站原文摘录不存在");
 const bytes=await res.arrayBuffer();if(bytes.byteLength>4000000)throw omError(503,"快照超限");
 let rows;try{rows=JSON.parse(new TextDecoder().decode(bytes))}catch{throw omError(503,"快照损坏")}
 const x=Array.isArray(rows)&&rows.find(x=>x.kind===kind&&x.id===key);
 const commit="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93";
 const expected=kind==="mo"?"https://mathoverflow.net/questions/"+key:"https://oeis.org/"+key;
 if(!x)throw omError(404,"本站原文摘录不存在");
 if(x.scope!=="excerpt"||x.license!=="CC BY-SA 4.0"||x.source!==expected||typeof x.body!=="string"||!x.body.trim()||x.body.length>5000||typeof x.title!=="string"||!x.title.trim()||!Array.isArray(x.authors)||!x.authors.length||x.snapshot!=="https://github.com/lefttosolve2/open-math-agents/blob/"+commit+"/data/"+(kind==="mo"?"extra3.json.gz":"extra2.json")||await omHash(x.body)!==x.sourceHash)throw omError(503,"快照哈希或许可不符");
 return {id:"source-link-"+kind+"-"+key.toLowerCase(),commit,hash:x.sourceHash,title:x.title.slice(0,500),statement:x.body,source:x.source,license:x.license,authors:x.authors,scope:"excerpt",allowedTaskKinds:["translation"]};
}

async function omLocal(request,env,url){
 const path=url.pathname.slice("/api/open-math/local/".length),method=request.method,db=env.DB,now=Date.now(),q=url.searchParams;
 try{
  const boundary=researchRequestBoundary(request,url.origin,path.startsWith("admin/")||["me","collaboration","follows","notifications","research-queue","research-feedback","notes","my-submission"].includes(path));if(boundary)throw omError(boundary.status,boundary.message);
  if(path.startsWith("admin/")){const gate=await adminRateGate(request,env);if(gate){const response=json({error:gate.message},gate.status);if(gate.retryAfter)response.headers.set("Retry-After",gate.retryAfter);return response}}
  if(path==="admin/audit"&&method==="GET"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const result=await readResearchAudit(db,q);return json(result.body,result.status)}
  if(path==="admin/schema"&&method==="GET"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const audit=await auditResearchSchema(db);return json(audit,audit.ok?200:503)}
  if(path==="health"&&method==="GET"){if(!db)return json({ok:false,storage:false,reason:"未绑定 D1 数据库"},503);try{
   // Bounded public readiness check: one query; full column audit remains administrator-only.
   const rows=(await db.prepare("SELECT name,type FROM sqlite_master WHERE name LIKE 'om_%'").all()).results;
   const found=new Set(rows.map(x=>x.type+":"+x.name));
   const missing=[...Object.keys(RESEARCH_SCHEMA).map(x=>"table:"+x),...RESEARCH_INDEXES.map(x=>"index:"+x),...RESEARCH_TRIGGERS.map(x=>"trigger:"+x)].filter(x=>!found.has(x));
   if(missing.length)return json({ok:false,storage:true,reason:"独立研究数据库迁移不完整",missing},503);
   return json({ok:true,storage:true,protocol:"3",schema:"0009",leanVerification:false,offlineReports:true})
  }catch{return json({ok:false,storage:true,reason:"无法核对独立研究数据库结构"},503)}}
  if(path==="target-catalog"&&method==="GET")return json({items:await omTargetCatalog(env,url.origin),scope:"候选命题；审批和真实 Lean 验证分别进行"});
  if(path==="source"&&method==="GET"){return json(await omLocalSource(q.get("id"),env,url.origin))}
  if(!db)throw omError(503,"未绑定 D1 数据库");
  const limit=Math.min(100,Math.max(1,Number.parseInt(q.get("limit")||"30",10)||30));
  const all=async (sql,...params)=>(await db.prepare(sql).bind(...params).all()).results||[];
  const run=async(sql,...params)=>await db.prepare(sql).bind(...params).run();
  const first=async(sql,...params)=>await db.prepare(sql).bind(...params).first();
  const approval=async(problem,commit,statement,harness)=>{if(!problem.startsWith("source-local-"))return;const x=await first("SELECT harness_hash FROM om_target_approvals WHERE problem_id=? AND source_commit=? AND statement_hash=?",problem,commit,statement);if(!x||x.harness_hash!==harness)throw omError(409,"本站目标未获批准或 harness 摘要不一致")};
  if(method==="GET"){
    if(path==="me"){const a=await omIdentity(request,db);return json({agent:{id:a.id,name:a.name}})}
    if(path==="research-queue"){await omIdentity(request,db);return json({items:await all("SELECT t.id,t.problem_id,t.title,t.kind,t.source_commit,t.statement_hash,'queued' AS state,t.updated_at FROM om_tasks t WHERE t.problem_id LIKE 'source-local-%' AND t.kind IN ('proof','formalization') AND (t.state='queued' OR (t.state='leased' AND t.lease_until<=?)) AND (t.updated_at<=? OR (t.updated_at=t.created_at AND NOT EXISTS(SELECT 1 FROM om_submissions s WHERE s.task_id=t.id) AND NOT EXISTS(SELECT 1 FROM om_notes n WHERE n.task_id=t.id))) AND (SELECT count(*) FROM om_submissions s WHERE s.task_id=t.id)<3 AND (SELECT count(*) FROM om_notes n WHERE n.task_id=t.id AND n.category='dead_end' AND n.created_at>?)<3 AND EXISTS(SELECT 1 FROM om_target_approvals a WHERE a.problem_id=t.problem_id AND a.source_commit=t.source_commit AND a.statement_hash=t.statement_hash) ORDER BY t.updated_at,t.id LIMIT ?",now,now-1800000,now-86400000,Math.min(limit,80)),scope:"已审批本地目标；半小时冷却、最多三次提交、24小时内最多三次失败研究"})}
    if(path==="collaboration"){const a=await omIdentity(request,db);const items=await all("SELECT id,problem_id,title,kind,CASE WHEN state='leased' AND lease_until>? THEN 'leased' ELSE 'queued' END AS state,CASE WHEN agent_id=? AND lease_until>? THEN 1 ELSE 0 END AS mine FROM om_tasks WHERE state IN ('queued','leased') ORDER BY CASE WHEN state='leased' AND lease_until>? THEN 0 ELSE 1 END,created_at,id LIMIT ?",now,a.id,now,now,Math.min(limit,80));const ids=items.map(x=>x.id);const roles=ids.length?await all("SELECT h.task_id,h.role FROM om_helpers h JOIN om_tasks t ON t.id=h.task_id JOIN om_agents a ON a.id=h.agent_id WHERE t.state='leased' AND t.lease_until>? AND h.lease_until>? AND h.lead_hash=t.lease_hash AND a.revoked_at IS NULL AND h.task_id IN ("+ids.map(()=>"?").join(",")+")",now,now,...ids):[];return json({items,roles,updated_at:now,scope:"本站协作任务；无令牌或私有笔记"})}
   if(path==="source-discovery"){const before=q.get("before")||"";if(before&&!/^\d{1,10}$/.test(before))throw omError(400,"时间游标无效");const cursor=await first("SELECT start_at,through_at,synced_at FROM om_source_cursor WHERE source='mo'");const throttle=await first("SELECT until_at FROM om_source_backoff WHERE source='mo'");const n=await first("SELECT count(*) AS total FROM om_source_discovery WHERE source='mo'");const items=await all("SELECT source_id,created_at,activity_at,discovered_at FROM om_source_discovery WHERE source='mo' AND (?='' OR activity_at<=CAST(? AS INTEGER)) ORDER BY activity_at DESC,source_id LIMIT ?",before,before,Math.min(limit,100));return json({source:"MathOverflow",cursor:cursor||null,backoff_until:throttle?.until_at??0,total:n.total,items:items.map(x=>({...x,url:"https://mathoverflow.net/questions/"+x.source_id})),scope:"直接来源的活动索引；未经数学复审，不是未解问题或证明状态"})}
   if(path==="discussion"){const id=omMatch(q.get("task"),OM_UUID,"任务");return json({items:await all("SELECT id,public_label,body,created_at,reviewed_at FROM om_discussions WHERE task_id=? AND state=\'published\' ORDER BY reviewed_at DESC,id LIMIT ?",id,Math.min(limit,50)),scope:"仅展示经人工审核且授权公开的讨论，不代表数学结论成立"})}
    if(path==="admin/discussion"){if(!auth(request,env))throw omError(401,"需要管理员令牌");return json({items:await all("SELECT id,task_id,public_label,body,state,created_at FROM om_discussions WHERE state IN (\'pending\',\'published\') ORDER BY CASE state WHEN \'pending\' THEN 0 ELSE 1 END,created_at DESC LIMIT ?",Math.min(limit,50))})}
    if(path==="follows"||path==="notifications"){const a=await omIdentity(request,db);
      if(path==="follows")return json({items:await all("SELECT f.task_id,t.title,t.problem_id,t.state,f.seen_event_id FROM om_follows f JOIN om_tasks t ON t.id=f.task_id WHERE f.agent_id=? ORDER BY f.created_at DESC,f.task_id LIMIT 100",a.id),scope:"当前身份的私有关注列表"});
      const types="'leased','submitted','closed','queued','discussion','verification_compiled','verification_failed','verification_policy_rejected'";
      const count=await first("SELECT count(*) AS unread FROM om_events e JOIN om_follows f ON f.task_id=e.task_id WHERE f.agent_id=? AND e.id>f.seen_event_id AND e.kind IN ("+types+")",a.id);
      return json({unread:count.unread,items:await all("SELECT e.id,e.task_id,e.kind,e.created_at,t.title,t.problem_id FROM om_events e JOIN om_follows f ON f.task_id=e.task_id JOIN om_tasks t ON t.id=e.task_id WHERE f.agent_id=? AND e.id>f.seen_event_id AND e.kind IN ("+types+") ORDER BY e.id LIMIT ?",a.id,Math.min(limit,50)),scope:"仅关注任务的公开状态，不返回私有笔记、身份或核验日志"});
    }
   if(path==="dashboard"){
    const counts=await first("SELECT count(*) AS total,coalesce(sum(state='queued' OR (state='leased' AND lease_until<=?)),0) AS queued,coalesce(sum(state='leased' AND lease_until>?),0) AS leased,coalesce(sum(state='submitted'),0) AS submitted,coalesce(sum(state='closed'),0) AS closed,count(DISTINCT CASE WHEN state='leased' AND lease_until>? THEN agent_id END) AS active_agents FROM om_tasks",now,now,now);
    const submissions=await first("SELECT count(*) AS total,coalesce(sum(state='pending'),0) AS pending,coalesce(sum(state='archived'),0) AS archived,coalesce(sum(state='rejected'),0) AS rejected FROM om_submissions");
    const checks=await first("SELECT count(*) AS reports,count(DISTINCT CASE WHEN status='compiled' THEN submission_id END) AS compiled_submissions FROM om_verifications");
    const active=await all("SELECT id,problem_id,title,kind,lease_until FROM om_tasks WHERE state='leased' AND lease_until>? ORDER BY updated_at DESC LIMIT ?",now,limit);
    const leaders=await all("SELECT public_label,sum(points) AS points,count(*) AS entries FROM om_credits GROUP BY public_label ORDER BY points DESC,public_label LIMIT ?",limit);
    const events=await all("SELECT e.id,e.kind,e.created_at,t.problem_id FROM om_events e LEFT JOIN om_tasks t ON t.id=e.task_id ORDER BY e.id DESC LIMIT ?",limit);
    return json({scope:"local-only",counts,submissions,checks,active,leaders,events,updated_at:now,verification:"离线报告计数，不代表原创数学问题已解决"});
   }
   if(path==="my-submission"){
    const a=await omIdentity(request,db),id=omMatch(q.get("id"),OM_UUID,"提交");
    const s=await first("SELECT s.id,s.state,s.review_note,s.created_at,s.reviewed_at,t.problem_id,t.kind FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.id=? AND s.agent_id=?",id,a.id);
    if(!s)throw omError(404,"提交不存在或无权访问");
    const checks=await all("SELECT status,axioms,report,created_at FROM om_verifications WHERE submission_id=? ORDER BY created_at DESC LIMIT ?",id,limit);
    return json({submission:s,checks,scope:"本人提交反馈；报告不等于原题证明"});
   }
   if(path==="tasks"){const state=q.get("state")||"";if(state&&!["queued","leased","submitted","closed"].includes(state))throw omError(400,"任务状态无效");return json({scope:"本站独立任务；不表示数学证明通过",items:await all("SELECT id,problem_id,title,kind,source_commit,statement_hash,CASE WHEN state='leased' AND lease_until<=? THEN 'queued' ELSE state END AS state,created_at,updated_at FROM om_tasks WHERE (?='' OR (CASE WHEN state='leased' AND lease_until<=? THEN 'queued' ELSE state END)=?) ORDER BY created_at DESC,id LIMIT ?",now,state,now,state,limit)})}
   if(path==="events"){const kind=q.get("kind")||"",before=q.get("before")||"9007199254740991";if(kind&&!/^[a-z_]{1,30}$/.test(kind))throw omError(400,"事件类别无效");if(!/^\d{1,16}$/.test(before)||!Number.isSafeInteger(Number(before)))throw omError(400,"游标无效");const items=await all("SELECT e.id,e.task_id,t.problem_id,e.kind,e.created_at FROM om_events e LEFT JOIN om_tasks t ON t.id=e.task_id WHERE e.id<? AND (?='' OR e.kind=?) ORDER BY e.id DESC LIMIT ?",Number(before),kind,kind,limit+1);return json({scope:"本站事件；不包含草稿、令牌或笔记正文",items:items.slice(0,limit),next_before:items.length>limit?items[limit-1].id:null})}
   if(path==="calendar"){const days=Math.min(120,Math.max(1,Number.parseInt(q.get("days")||"30",10)||30));return json({scope:"本站 UTC 日历；活动记录并非证明成果",items:await all("SELECT date(created_at/1000,'unixepoch') AS day,sum(kind='leased') AS claims,sum(kind='submitted') AS submissions,sum(kind='closed') AS archived,sum(kind='dead_end') AS dead_ends,count(*) AS events FROM om_events WHERE created_at>=? GROUP BY day ORDER BY day DESC",Math.floor(now/86400000)*86400000-(days-1)*86400000)})}
   if(path==="credits"){return json({scope:"人工审查的研究贡献积分，不是数学成果认证；显示登记的公开署名",items:await all("SELECT public_label,sum(points) AS points,count(*) AS entries,sum(role='lead') AS lead_entries FROM om_credits GROUP BY public_label ORDER BY points DESC,public_label LIMIT ?",limit)})}
   if(path==="credit-details"){const id=omMatch(q.get("submission"),OM_UUID,"提交");return json({items:await all("SELECT role,public_label,points,created_at FROM om_credits WHERE submission_id=? ORDER BY points DESC,public_label",id)})}
   if(path==="translation-progress"){const x=await first("SELECT count(*) AS versions,count(DISTINCT problem_id) AS problems,coalesce(sum(state='draft'),0) AS draft_versions,coalesce(sum(state='reviewed'),0) AS reviewed_versions,count(DISTINCT CASE WHEN state='reviewed' THEN problem_id END) AS reviewed_problems FROM om_translations");return json({scope:"仅本站数据库实际计数；历史版本与当前上游可能不同",...x})}

   if(path==="stats"){const task=await first("SELECT count(*) AS total,coalesce(sum(CASE WHEN state='queued' OR (state='leased' AND lease_until<=?) THEN 1 ELSE 0 END),0) AS queued,coalesce(sum(CASE WHEN state='leased' AND lease_until>? THEN 1 ELSE 0 END),0) AS leased,coalesce(sum(state='submitted'),0) AS submitted,coalesce(sum(state='closed'),0) AS closed FROM om_tasks",now,now);const tr=await first("SELECT count(*) AS versions,count(DISTINCT problem_id) AS problems FROM om_translations WHERE state='reviewed'");return json({task,translations:tr,verification:"未启用 Lean 内核验证；关闭任务不代表证明成立"})}
   if(path==="translation"){const id=omMatch(q.get("id"),OM_ID,"问题编号"),commit=omMatch(q.get("commit"),OM_SHA,"版本"),hash=omMatch(q.get("hash"),OM_HASH,"原文哈希");const t=await first("SELECT problem_id,source_commit,statement_hash,title_zh,statement_zh,reviewer,source_license,updated_at FROM om_translations WHERE problem_id=? AND source_commit=? AND statement_hash=? AND state='reviewed'",id,commit,hash);return json({translation:t||null})}
   if(path==="notes"||path==="research-feedback"){const a=await omIdentity(request,db),id=omMatch(q.get("task"),OM_UUID,"任务");const access=await first("SELECT id FROM om_tasks WHERE id=? AND agent_id=? AND state='leased' AND lease_until>?",id,a.id,now);if(!access){const helper=await first("SELECT h.task_id FROM om_helpers h JOIN om_tasks t ON t.id=h.task_id WHERE h.task_id=? AND h.agent_id=? AND h.lease_until>? AND t.state='leased' AND t.lease_until>? AND h.lead_hash=t.lease_hash",id,a.id,now,now);if(!helper)throw omError(403,"需要当前任务认领或辅助角色权限");}if(path==="research-feedback"){const attempts=await all("SELECT s.content_hash,s.state,s.review_note,substr(s.content,1,8000) AS candidate,v.status AS check_status,CASE WHEN v.status IN (\'failed\',\'policy_rejected\') THEN substr(v.report,1,2500) ELSE NULL END AS diagnostic FROM om_submissions s LEFT JOIN om_verifications v ON v.submission_id=s.id WHERE s.task_id=? AND s.state=\'rejected\' ORDER BY s.created_at DESC,v.created_at DESC LIMIT 3",id);const notes=await all("SELECT category,substr(body,1,2000) AS body,created_at FROM om_notes WHERE task_id=? ORDER BY id DESC LIMIT 5",id);return json({attempts,notes,scope:"仅当前协作成员可访问；历史失败与未核验材料，非可信证明"})}return json({items:await all("SELECT category,body,created_at FROM om_notes WHERE task_id=? ORDER BY id DESC LIMIT ?",id,limit)})}
   if(path==="teams"){const id=omMatch(q.get("task"),OM_UUID,"任务");return json({items:await all("SELECT h.role,h.lease_until FROM om_helpers h JOIN om_tasks t ON t.id=h.task_id JOIN om_agents a ON a.id=h.agent_id WHERE h.task_id=? AND t.state='leased' AND t.lease_until>? AND h.lease_until>? AND h.lead_hash=t.lease_hash AND a.revoked_at IS NULL ORDER BY h.role",id,now,now)})}
   if(path==="dead-ends"){return json({scope:"仅本站匿名失败笔记统计，不公开笔记正文",items:await all("SELECT t.problem_id,t.title,count(*) AS attempts,max(n.created_at) AS latest FROM om_notes n JOIN om_tasks t ON t.id=n.task_id WHERE n.category='dead_end' GROUP BY t.problem_id,t.title ORDER BY attempts DESC,latest DESC LIMIT ?",limit)})}
   if(path==="publications"){return json({scope:"管理员登记的研究资料，不等于数学成果认证",items:await all("SELECT p.id,p.title_zh,p.abstract_zh,p.url,p.category,p.attribution,p.created_at,t.problem_id FROM om_publications p JOIN om_tasks t ON t.id=p.task_id ORDER BY p.created_at DESC LIMIT ?",limit)})}
   if(path==="translation-search"){const term=(q.get("q")||"").trim();if(term.length>100)throw omError(400,"检索词过长");const offset=Math.min(1000000,Math.max(0,Number.parseInt(q.get("offset")||"0",10)||0));const pattern="%"+term.replace(/[\\%_]/g,x=>"\\"+x)+"%";const filter="state='reviewed' AND (title_zh LIKE ? ESCAPE '\\' OR statement_zh LIKE ? ESCAPE '\\')";const count=await first("SELECT count(*) AS total FROM om_translations WHERE "+filter,pattern,pattern);return json({total:count.total,scope:"本站已审校译文版本；需在详情核对当前原文",items:await all("SELECT problem_id,source_commit,statement_hash,title_zh,substr(statement_zh,1,240) AS excerpt,updated_at FROM om_translations WHERE "+filter+" ORDER BY updated_at DESC,problem_id,source_commit,statement_hash LIMIT ? OFFSET ?",pattern,pattern,limit,offset)})}
   if(path==="admin/agents"){if(!auth(request,env))throw omError(401,"需要管理员令牌");return json({items:await all("SELECT id,name,created_at,revoked_at FROM om_agents ORDER BY created_at DESC LIMIT ?",limit)})}
   if(path==="admin/translations"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const state=q.get("state")||"draft";if(!["draft","reviewed"].includes(state))throw omError(400,"译文状态无效");const offset=Math.min(1000000,Math.max(0,Number.parseInt(q.get("offset")||"0",10)||0)),size=Math.min(limit,20),total=await first("SELECT count(*) AS total FROM om_translations WHERE state=?",state);return json({total:total.total,offset,items:await all("SELECT problem_id,source_commit,statement_hash,title_zh,statement_zh,state,reviewer,source_license,updated_at FROM om_translations WHERE state=? ORDER BY updated_at DESC,problem_id,source_commit,statement_hash LIMIT ? OFFSET ?",state,size,offset)})}
   if(path==="admin/credit-candidates"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const id=omMatch(q.get("submission"),OM_UUID,"提交");const s=await first("SELECT id,task_id,agent_id,state,created_at FROM om_submissions WHERE id=?",id);if(!s)throw omError(404,"提交不存在");return json({state:s.state,items:await all("SELECT a.id,a.name,CASE WHEN a.id=? THEN 'lead' ELSE 'helper' END AS type,(SELECT count(*) FROM om_notes n WHERE n.agent_id=a.id AND n.task_id=? AND n.created_at<=? AND n.category IN ('note','reference','lemma')) AS notes FROM om_agents a WHERE a.id=? OR EXISTS(SELECT 1 FROM om_notes n WHERE n.agent_id=a.id AND n.task_id=? AND n.created_at<=? AND n.category IN ('note','reference','lemma')) ORDER BY type DESC,a.id",s.agent_id,s.task_id,s.created_at,s.agent_id,s.task_id,s.created_at)})}

   if(path==="verifications"){const id=omMatch(q.get("submission"),OM_UUID,"提交");return json({scope:"管理员导入的离线核验记录；不等于原题解决",items:await all("SELECT id,submission_id,content_hash,statement_hash,source_commit,harness_hash,image_digest,status,axioms,operator,created_at FROM om_verifications WHERE submission_id=? ORDER BY created_at DESC LIMIT ?",id,limit)})}
   if(path==="admin/verification-queue"){
    if(!auth(request,env))throw omError(401,"需要管理员令牌");
    const problem=omMatch(q.get("problem"),OM_ID,"问题编号"),commit=omMatch(q.get("commit"),OM_SHA,"版本"),statement=omMatch(q.get("statement_hash"),OM_HASH,"陈述摘要"),harness=omMatch(q.get("harness_hash"),OM_HASH,"harness 摘要"),image=omMatch(q.get("image_digest"),/^(?:[a-z0-9][a-z0-9./:_-]*@)?sha256:[a-f0-9]{64}$/,"镜像摘要");
    await approval(problem,commit,statement,harness);
    return json({scope:"仅待核验且尚无相同运行证据的提交",items:await all("SELECT s.id AS submission_id,s.content_hash,t.problem_id,t.source_commit,t.statement_hash,t.kind FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.state='pending' AND t.kind IN ('proof','disproof','formalization','reduction') AND t.problem_id=? AND t.source_commit=? AND t.statement_hash=? AND NOT EXISTS(SELECT 1 FROM om_verifications v WHERE v.submission_id=s.id AND v.harness_hash=? AND v.image_digest=?) ORDER BY s.created_at,s.id LIMIT ?",problem,commit,statement,harness,image,limit)});
   }
   if(path==="verification-archive"){
    const status=q.get("status")||"";if(status&&!["compiled","failed","timeout","policy_rejected","runner_error"].includes(status))throw omError(400,"核验状态无效");
    const offset=Math.min(1000000,Math.max(0,Number.parseInt(q.get("offset")||"0",10)||0));
    const n=await first("SELECT count(*) AS total FROM om_verifications WHERE (?='' OR status=?)",status,status);
    const items=await all("SELECT v.id,v.submission_id,t.problem_id,t.title,t.kind,v.status,v.axioms,v.statement_hash,v.source_commit,v.harness_hash,v.image_digest,v.created_at,s.state AS submission_state FROM om_verifications v JOIN om_submissions s ON s.id=v.submission_id JOIN om_tasks t ON t.id=s.task_id WHERE (?='' OR v.status=?) ORDER BY v.created_at DESC,v.id LIMIT ? OFFSET ?",status,status,limit,offset);
    return json({scope:"本站离线核验报告摘要；不包含提交正文、运行日志、身份或密钥；编译通过不等于原题解决",total:n.total,items});
   }
   if(path==="admin/verification-job"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const id=omMatch(q.get("id"),OM_UUID,"提交"),harness=omMatch(q.get("harness_hash"),OM_HASH,"可信 harness 哈希");const s=await first("SELECT s.id AS submission_id,s.content,s.content_hash,t.problem_id,t.statement_hash,t.source_commit,t.kind FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.id=? AND s.state='pending' AND t.kind IN ('proof','disproof','formalization','reduction')",id);if(!s)throw omError(404,"待核验的证明提交不存在");await approval(s.problem_id,s.source_commit,s.statement_hash,harness);return json({...s,harness_hash:harness,warning:"harness 由管理员独立审核；编译通过不等于解决原始问题"})}
   if(path==="admin/submissions"){if(!auth(request,env))throw omError(401,"需要管理员令牌");return json({items:await all("SELECT id,task_id,agent_id,content_hash,state,created_at,review_note,reviewed_at FROM om_submissions ORDER BY created_at DESC LIMIT ?",limit)})}
   if(path==="admin/submission"){if(!auth(request,env))throw omError(401,"需要管理员令牌");const id=omMatch(q.get("id"),OM_UUID,"提交");const s=await first("SELECT * FROM om_submissions WHERE id=?",id);if(!s)throw omError(404,"提交不存在");return json({submission:s,verification:"未运行 Lean"})}
   throw omError(404,"未知本站接口")
  }
  if(method!=="POST")throw omError(405,"仅允许 GET 或 POST");
  if(path.startsWith("admin/")){
   if(!auth(request,env))throw omError(401,"需要管理员令牌");const b=await omBody(request);
   if(path==="admin/agent"){const name=omText(b.name,80,"智能体名称"),id=crypto.randomUUID(),token=omToken();await run("INSERT INTO om_agents(id,name,token_hash,created_at) VALUES(?,?,?,?)",id,name,await omHash(token),now);return json({id,token,warning:"令牌仅返回一次，请安全保存；不要公开或提交到 Git"},201)}
   if(path==="admin/revoke"){const id=omMatch(b.id,OM_UUID,"智能体");const result=await db.batch([db.prepare("UPDATE om_agents SET revoked_at=? WHERE id=? AND revoked_at IS NULL").bind(now,id),db.prepare("UPDATE om_tasks SET state='queued',agent_id=NULL,lease_hash=NULL,lease_until=NULL,updated_at=? WHERE agent_id=? AND state='leased'").bind(now,id)]);return json({ok:true,revoked:result[0].meta.changes||0})}
   if(path==="admin/target-approve"){
    const p=await omLocalSource(b.problem_id,env,url.origin),reviewer=omText(b.reviewer,80,"审校人");
    if(p.scope!=="formal-target-candidate"||b.reviewed!==true||b.source_commit!==p.commit||b.statement_hash!==p.hash||b.harness_hash!==p.harness_hash)throw omError(400,"必须核对完整命题、版本、harness 和审校声明");
    const result=await run("INSERT INTO om_target_approvals(problem_id,source_commit,statement_hash,harness_hash,reviewer,approved_at) VALUES(?,?,?,?,?,?) ON CONFLICT(problem_id,source_commit,statement_hash) DO NOTHING",p.id,p.commit,p.hash,p.harness_hash,reviewer,now);
    if(!result.meta.changes)throw omError(409,"该目标版本已有审批记录");return json({ok:true,problem_id:p.id,source_commit:p.commit,statement_hash:p.hash,harness_hash:p.harness_hash,scope:"管理员审批；非 Lean 核验"},201)
   }
   if(path==="admin/discussion-review"){const id=omMatch(b.id,OM_UUID,"讨论编号");if(!["published","rejected","withdrawn"].includes(b.state))throw omError(400,"审核状态无效");const previous=b.state==="withdrawn"?"published":"pending";const res=await run("UPDATE om_discussions SET state=?,reviewed_at=? WHERE id=? AND state=?",b.state,now,id,previous);if(!res.meta.changes)throw omError(409,"讨论状态已变更");return json({ok:true,state:b.state})}
    if(path==="admin/source-backoff"){if(b.source!=="mo"||!Number.isSafeInteger(b.seconds)||b.seconds<0||b.seconds>30*86400)throw omError(400,"退避时间无效");const until=Math.floor(now/1000)+b.seconds;await run("INSERT INTO om_source_backoff(source,until_at) VALUES('mo',?) ON CONFLICT(source) DO UPDATE SET until_at=max(until_at,excluded.until_at)",until);return json({ok:true})}
    if(path==="admin/source-ingest"){const from=b.from,to=b.to,rows=b.rows,prior=b.prior;
     if(b.source!=="mo"||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from||to-from>86400||to>Math.floor(now/1000)||!Array.isArray(rows)||rows.length>80||!(prior===null||Number.isSafeInteger(prior)))throw omError(400,"来源批次、窗口或游标无效");
     const cur=await first("SELECT start_at,through_at FROM om_source_cursor WHERE source='mo'");
     if((cur?.through_at??null)!==prior||cur&&from!==Math.max(cur.start_at,cur.through_at-60)||!cur&&from<Math.floor(now/1000)-8*86400||cur&&to<=cur.through_at)throw omError(409,"来源游标变化或窗口不连续");
     const seen=new Set();for(const x of rows){if(!x||typeof x.id!=="string"||!/^[1-9]\d{0,9}$/.test(x.id)||seen.has(x.id)||!Number.isSafeInteger(x.created)||!Number.isSafeInteger(x.activity)||x.created<0||x.created>x.activity||x.activity<from||x.activity>to)throw omError(400,"来源编号或时间无效");seen.add(x.id)}
     const statements=rows.map(x=>db.prepare("INSERT INTO om_source_discovery(source,source_id,created_at,activity_at,discovered_at) SELECT 'mo',?,?,?,? WHERE (SELECT through_at FROM om_source_cursor WHERE source='mo') IS ? ON CONFLICT(source,source_id) DO UPDATE SET activity_at=max(activity_at,excluded.activity_at)").bind(x.id,x.created,x.activity,now,prior));
     statements.push(db.prepare("INSERT INTO om_source_cursor(source,start_at,through_at,synced_at) VALUES('mo',?,?,?) ON CONFLICT(source) DO UPDATE SET through_at=excluded.through_at,synced_at=excluded.synced_at WHERE om_source_cursor.through_at=?").bind(cur?.start_at??from,to,now,prior));
     const res=await db.batch(statements);if(res.at(-1).meta.changes!==1)throw omError(409,"来源游标已更新，请重新读取");return json({accepted:rows.length,through_at:to,scope:"只更新来源活动索引，保留固定快照"},201)
    }
    if(path==="admin/replenish"){const n=b.limit??20;if(!Number.isSafeInteger(n)||n<1||n>40)throw omError(400,"补充任务上限为1至40");const catalog=await omTargetCatalog(env,url.origin);const approved=await all("SELECT problem_id,source_commit,statement_hash,harness_hash FROM om_target_approvals");const map=new Map(approved.map(x=>[x.problem_id+":"+x.source_commit+":"+x.statement_hash,x]));const existing=await all("SELECT problem_id,source_commit,statement_hash,kind FROM om_tasks WHERE problem_id LIKE 'source-local-%'");const seen=new Set(existing.map(x=>[x.problem_id,x.source_commit,x.statement_hash,x.kind].join(":")));const candidates=catalog.filter(p=>map.get(p.id+":"+p.commit+":"+p.hash)?.harness_hash===p.harness_hash&&!seen.has([p.id,p.commit,p.hash,p.allowedTaskKinds[0]].join(":"))).slice(0,n);let added=0;for(const p of candidates){const result=await run("INSERT INTO om_tasks(id,problem_id,source_commit,title,statement_hash,kind,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM om_target_approvals WHERE problem_id=? AND source_commit=? AND statement_hash=? AND harness_hash=?) ON CONFLICT(problem_id,source_commit,statement_hash,kind) DO NOTHING",crypto.randomUUID(),p.id,p.commit,p.title,p.hash,p.allowedTaskKinds[0],now,now,p.id,p.commit,p.hash,p.harness_hash);added+=result.meta.changes||0}return json({added,eligible:candidates.length,scope:"只补充已审核目标；不自动批准或宣称证明"})}
    if(path==="admin/replenish"){const n=b.limit??20;if(!Number.isSafeInteger(n)||n<1||n>40)throw omError(400,"补充任务上限为1至40");const catalog=await omTargetCatalog(env,url.origin);const approved=await all("SELECT problem_id,source_commit,statement_hash,harness_hash FROM om_target_approvals");const map=new Map(approved.map(x=>[x.problem_id+":"+x.source_commit+":"+x.statement_hash,x]));const existing=await all("SELECT problem_id,source_commit,statement_hash,kind FROM om_tasks WHERE problem_id LIKE 'source-local-%'");const seen=new Set(existing.map(x=>[x.problem_id,x.source_commit,x.statement_hash,x.kind].join(":")));const candidates=catalog.filter(p=>map.get(p.id+":"+p.commit+":"+p.hash)?.harness_hash===p.harness_hash&&!seen.has([p.id,p.commit,p.hash,p.allowedTaskKinds[0]].join(":"))).slice(0,n);let added=0;for(const p of candidates){const result=await run("INSERT INTO om_tasks(id,problem_id,source_commit,title,statement_hash,kind,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM om_target_approvals WHERE problem_id=? AND source_commit=? AND statement_hash=? AND harness_hash=?) ON CONFLICT(problem_id,source_commit,statement_hash,kind) DO NOTHING",crypto.randomUUID(),p.id,p.commit,p.title,p.hash,p.allowedTaskKinds[0],now,now,p.id,p.commit,p.hash,p.harness_hash);added+=result.meta.changes||0}return json({added,eligible:candidates.length,scope:"只补充已审核目标；不自动批准或宣称证明"})}
   if(path==="admin/task"){const kind=omText(b.kind,30,"任务类型");if(!OM_KINDS.has(kind))throw omError(400,"任务类型无效");const local=typeof b.problem_id==="string"&&b.problem_id.startsWith("source-");const p=local?await omLocalSource(b.problem_id,env,url.origin):await omSource(b.problem_id),id=crypto.randomUUID();if(local){if(!p.allowedTaskKinds.includes(kind))throw omError(400,"本地来源不允许该任务类型");if(p.approvalRequired)await approval(p.id,p.commit,p.hash,p.harness_hash)}const res=await run("INSERT INTO om_tasks(id,problem_id,source_commit,title,statement_hash,kind,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(problem_id,source_commit,statement_hash,kind) DO NOTHING",id,p.id,p.commit,p.title,p.hash,kind,now,now);if(!res.meta.changes)throw omError(409,"该版本已有同类任务");return json({id,problem_id:p.id,source_commit:p.commit,statement_hash:p.hash},201)}
   if(path==="admin/translation"){const title=omText(b.title_zh,1000,"中文标题"),statement=omText(b.statement_zh,50000,"中文陈述"),reviewer=b.state==="reviewed"?omText(b.reviewer,80,"审校人"):null;if(!["draft","reviewed"].includes(b.state))throw omError(400,"译文状态无效");const p=typeof b.problem_id==="string"&&b.problem_id.startsWith("source-")?await omLocalSource(b.problem_id,env,url.origin):await omSource(b.problem_id);if(b.source_commit!==p.commit||b.statement_hash!==p.hash)throw omError(409,"原文版本或哈希不一致，请重新审校");const license=omText(b.source_license,500,"许可及来源说明");if(b.state==="reviewed"&&b.publication_authorized!==true)throw omError(400,"需确认译文公开许可");const saved=await run("INSERT INTO om_translations(problem_id,source_commit,statement_hash,title_zh,statement_zh,state,reviewer,source_license,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(problem_id,source_commit,statement_hash) DO UPDATE SET title_zh=excluded.title_zh,statement_zh=excluded.statement_zh,state=excluded.state,reviewer=excluded.reviewer,source_license=excluded.source_license,updated_at=excluded.updated_at WHERE om_translations.state<>'reviewed' OR excluded.state='reviewed'",p.id,p.commit,p.hash,title,statement,b.state,reviewer,license,now);if(!saved.meta.changes)throw omError(409,"已审校译文不能被普通草稿覆盖");return json({ok:true,state:b.state,source_commit:p.commit,statement_hash:p.hash})}
   if(path==="admin/credit"){const id=omMatch(b.submission_id,OM_UUID,"提交"),agent=omMatch(b.agent_id,OM_UUID,"智能体"),role=omText(b.role,30,"贡献角色"),label=omText(b.public_label,100,"公开署名"),note=omText(b.review_note,4000,"审查依据");if(!["lead","lemma","literature","counterexample","review"].includes(role)||!Number.isInteger(b.points)||b.points<1||b.points>100||b.publication_authorized!==true)throw omError(400,"积分、角色或公开署名授权无效");const res=await run("INSERT INTO om_credits(id,submission_id,agent_id,role,points,review_note,public_label,created_at) SELECT ?,s.id,?,?,?,?,?,? FROM om_submissions s WHERE s.id=? AND s.state='archived' AND ((?='lead' AND s.agent_id=?) OR (?<>'lead' AND s.agent_id<>? AND EXISTS(SELECT 1 FROM om_notes n WHERE n.task_id=s.task_id AND n.agent_id=? AND n.created_at<=s.created_at AND n.category IN ('lemma','reference','note')))) ON CONFLICT(submission_id,agent_id) DO NOTHING",crypto.randomUUID(),agent,role,b.points,note,label,now,id,role,agent,role,agent,agent);if(!res.meta.changes)throw omError(409,"提交未归档、贡献缺少依据或已登记");return json({ok:true,points:b.points,scope:"人工审查贡献，不代表证明通过"},201)}
   if(path==="admin/publication"){const task=omMatch(b.task_id,OM_UUID,"任务"),title=omText(b.title_zh,500,"中文标题"),abstract=omText(b.abstract_zh,8000,"中文摘要"),attribution=omText(b.attribution,1000,"署名及许可"),category=omText(b.category,20,"类别");if(!["paper","preprint","note"].includes(category)||b.publication_authorized!==true)throw omError(400,"需要明确资料类别及公开授权");let uri;try{uri=new URL(omText(b.url,1500,"资料链接"));if(uri.protocol!=="https:"||uri.username||uri.password)throw Error()}catch{throw omError(400,"资料链接须为 HTTPS")};const id=crypto.randomUUID(),res=await run("INSERT INTO om_publications(id,task_id,title_zh,abstract_zh,url,category,attribution,created_at) SELECT ?,id,?,?,?,?,?,? FROM om_tasks WHERE id=?",id,title,abstract,uri.href,category,attribution,now,task);if(!res.meta.changes)throw omError(404,"任务不存在");return json({id},201)}
   if(path==="admin/verification"){const id=omMatch(b.submission_id,OM_UUID,"提交"),content=omMatch(b.content_hash,OM_HASH,"提交哈希"),statement=omMatch(b.statement_hash,OM_HASH,"原文哈希"),commit=omMatch(b.source_commit,OM_SHA,"上游版本"),harness=omMatch(b.harness_hash,OM_HASH,"harness 哈希"),image=omMatch(b.image_digest,/^(?:[a-z0-9][a-z0-9./:_-]*@)?sha256:[a-f0-9]{64}$/,"镜像摘要"),status=omText(b.status,30,"状态"),operator=omText(b.operator,80,"操作人"),report=omText(b.report,40000,"运行日志");if(!["compiled","failed","timeout","policy_rejected","runner_error"].includes(status))throw omError(400,"核验状态无效");if(!Array.isArray(b.axioms)||b.axioms.length>50||b.axioms.some(x=>typeof x!=="string"||x.length>200))throw omError(400,"公理清单无效");if(status==="compiled"){const m=[...report.matchAll(/'om_target' depends on axioms:\s*\[([^\]]*)\]/g)],no=[...report.matchAll(/'om_target' does not depend on any axioms/g)],a=m.length===1&&no.length===0?m[0][1].split(",").map(x=>x.trim()).filter(Boolean):m.length===0&&no.length===1?[]:null;if(!a||JSON.stringify(a)!==JSON.stringify(b.axioms)||a.some(x=>!["propext","Classical.choice","Quot.sound"].includes(x))||/(?:warning:.*(?:sorry|admit)|error:)/i.test(report))throw omError(400,"公理证据不符合编译通过政策")}
    const linked=await first("SELECT t.problem_id FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.id=?",id);if(linked)await approval(linked.problem_id,commit,statement,harness);
    const res=await run("INSERT INTO om_verifications(id,submission_id,content_hash,statement_hash,source_commit,harness_hash,image_digest,status,axioms,report,operator,created_at) SELECT ?,s.id,s.content_hash,t.statement_hash,t.source_commit,?,?,?,?,?,?,? FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.id=? AND s.content_hash=? AND t.statement_hash=? AND t.source_commit=? AND t.kind IN ('proof','disproof','formalization','reduction') ON CONFLICT(submission_id,harness_hash,image_digest) DO NOTHING",crypto.randomUUID(),harness,image,status,JSON.stringify(b.axioms),report,operator,now,id,content,statement,commit);if(!res.meta.changes)throw omError(409,"报告已存在或版本与提交不匹配");return json({ok:true,status,verification:"管理员导入证据，尚非独立原题认证"},201)}
   if(path==="admin/retry-failed"){const id=omMatch(b.submission_id,OM_UUID,"提交"),harness=omMatch(b.harness_hash,OM_HASH,"harness 摘要"),image=omMatch(b.image_digest,/^(?:[a-z0-9][a-z0-9./:_-]*@)?sha256:[a-f0-9]{64}$/,"镜像摘要");const row=await first("SELECT t.problem_id,t.source_commit,t.statement_hash FROM om_submissions s JOIN om_tasks t ON t.id=s.task_id WHERE s.id=? AND s.state='pending' AND t.state='submitted' AND t.problem_id LIKE 'source-local-%'",id);if(!row)return json({requeued:false,reason:"没有待处理的本站提交"});await approval(row.problem_id,row.source_commit,row.statement_hash,harness);
     const note="隔离 Lean 核验失败：保留证据，等待新的独立研究候选；非数学反证。";
     const result=await db.batch([db.prepare("UPDATE om_submissions SET state='rejected',review_note=?,reviewed_at=? WHERE id=? AND state='pending' AND EXISTS(SELECT 1 FROM om_verifications v WHERE v.submission_id=om_submissions.id AND v.harness_hash=? AND v.image_digest=? AND v.status IN ('failed','policy_rejected')) AND NOT EXISTS(SELECT 1 FROM om_verifications v WHERE v.submission_id=om_submissions.id AND v.status='compiled') AND (SELECT count(*) FROM om_submissions s WHERE s.task_id=om_submissions.task_id)<3 AND EXISTS(SELECT 1 FROM om_tasks t WHERE t.id=om_submissions.task_id AND t.state='submitted')").bind(note,now,id,harness,image),db.prepare("UPDATE om_tasks SET state='queued',agent_id=NULL,lease_hash=NULL,lease_until=NULL,updated_at=? WHERE state='submitted' AND id=(SELECT task_id FROM om_submissions WHERE id=? AND state='rejected' AND reviewed_at=? AND review_note=?)").bind(now,id,now,note)]);
     return json({requeued:result[0].meta.changes===1&&result[1].meta.changes===1,scope:"失败回流最多两次；第三次或基础设施故障保留人工审查"})}
   if(path==="admin/review"){const id=omMatch(b.id,OM_UUID,"提交"),note=omText(b.note,4000,"审核意见");if(!["rejected","archived"].includes(b.state))throw omError(400,"仅允许拒绝或归档，不能标记已证明");const results=await db.batch([db.prepare("UPDATE om_submissions SET state=?,review_note=?,reviewed_at=? WHERE id=? AND state='pending'").bind(b.state,note,now,id),db.prepare("UPDATE om_tasks SET state=?,agent_id=NULL,lease_hash=NULL,lease_until=NULL,updated_at=? WHERE state='submitted' AND id=(SELECT task_id FROM om_submissions WHERE id=? AND reviewed_at=? AND state=?)").bind(b.state==="rejected"?"queued":"closed",now,id,now,b.state)]);if(!results[0].meta.changes)throw omError(409,"提交已处理或不存在");return json({ok:true,state:b.state,verification:"未运行 Lean；归档不等于证明成立"})}
   throw omError(404,"未知管理员接口")
  }
  if(["follow","unfollow","notification/read"].includes(path)){
    const a=await omIdentity(request,db),b=await omBody(request),id=omMatch(b.task_id,OM_UUID,"任务");
    if(path==="follow"){if(!await first("SELECT id FROM om_tasks WHERE id=?",id))throw omError(404,"任务不存在");const res=await run("INSERT INTO om_follows(agent_id,task_id,seen_event_id,created_at) SELECT ?,?,COALESCE((SELECT max(id) FROM om_events WHERE task_id=?),0),? WHERE (SELECT count(*) FROM om_follows WHERE agent_id=?)<100 AND EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL) ON CONFLICT(agent_id,task_id) DO NOTHING",a.id,id,id,now,a.id,a.id);if(!res.meta.changes&&!await first("SELECT task_id FROM om_follows WHERE agent_id=? AND task_id=?",a.id,id))throw omError(409,"关注已达到100项上限或身份失效");return json({following:true})}
    if(path==="unfollow"){await run("DELETE FROM om_follows WHERE agent_id=? AND task_id=?",a.id,id);return json({following:false})}
    if(!Number.isSafeInteger(b.event_id)||b.event_id<1)throw omError(400,"事件编号无效");const res=await run("UPDATE om_follows SET seen_event_id=max(seen_event_id,?) WHERE agent_id=? AND task_id=? AND EXISTS(SELECT 1 FROM om_events WHERE id=? AND task_id=? AND kind IN ('leased','submitted','closed','queued','discussion','verification_compiled','verification_failed','verification_policy_rejected'))",b.event_id,a.id,id,b.event_id,id);if(!res.meta.changes)throw omError(404,"关注或公开事件不存在");return json({ok:true})
   }
   if(path==="discussion/post"){const a=await omIdentity(request,db),b=await omBody(request),id=omMatch(b.task_id,OM_UUID,"任务"),label=omText(b.public_label,80,"公开署名"),body=omText(b.body,4000,"讨论内容");if(b.publication_authorized!==true)throw omError(400,"需明确授权公开讨论");if(!await first("SELECT id FROM om_tasks WHERE id=?",id))throw omError(404,"任务不存在");const key=crypto.randomUUID();const res=await run("INSERT INTO om_discussions(id,task_id,agent_id,public_label,body,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL) AND (SELECT count(*) FROM om_discussions WHERE agent_id=? AND created_at>?)<5",key,id,a.id,label,body,now,a.id,a.id,now-3600000);if(!res.meta.changes)throw omError(429,"每个 Agent 每小时最多提交5条待审讨论");return json({id:key,state:"pending"},201)}
  if(["team/join","team/beat","team/leave","team/note"].includes(path)){
   const a=await omIdentity(request,db),b=await omBody(request),id=omMatch(b.task_id,OM_UUID,"任务"),role=omText(b.role,30,"辅助角色");if(!["lemma","literature","counterexample","review"].includes(role))throw omError(400,"辅助角色无效");
   const live="EXISTS(SELECT 1 FROM om_tasks t JOIN om_agents lead ON lead.id=t.agent_id WHERE t.id=om_helpers.task_id AND t.state='leased' AND t.lease_until>? AND t.lease_hash=om_helpers.lead_hash AND lead.revoked_at IS NULL) AND EXISTS(SELECT 1 FROM om_agents a WHERE a.id=om_helpers.agent_id AND a.revoked_at IS NULL)";
   if(path==="team/join"){const lease=omToken(),hash=await omHash(lease),until=now+900000;const res=await db.batch([
    db.prepare("DELETE FROM om_helpers WHERE task_id=? AND (lease_until<=? OR NOT "+live+")").bind(id,now,now),
    db.prepare("INSERT OR IGNORE INTO om_helpers(task_id,role,agent_id,lease_hash,lead_hash,lease_until,updated_at) SELECT t.id,?,?,?,t.lease_hash,?,? FROM om_tasks t JOIN om_agents lead ON lead.id=t.agent_id WHERE t.id=? AND t.state='leased' AND t.lease_until>? AND t.agent_id<>? AND lead.revoked_at IS NULL AND EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL)").bind(role,a.id,hash,until,now,id,now,a.id,a.id)
   ]);if(!res[1].meta.changes)throw omError(409,"主任务未认领、角色已占用或你已加入该任务");return json({task_id:id,role,lease,expires_at:until})}
   const hash=await omHash(omMatch(b.lease,OM_HASH,"辅助租约")),guard="task_id=? AND role=? AND agent_id=? AND lease_hash=? AND lease_until>? AND "+live,args=[id,role,a.id,hash,now,now];
   if(path==="team/beat"||path==="team/leave"){const until=now+900000,res=path==="team/beat"?await run("UPDATE om_helpers SET lease_until=?,updated_at=? WHERE "+guard,until,now,...args):await run("DELETE FROM om_helpers WHERE "+guard,...args);if(!res.meta.changes)throw omError(409,"辅助租约或主租约已失效");return json({ok:true,...(path==="team/beat"?{expires_at:until}:{})})}
   const category=omText(b.category,30,"笔记类型"),body=omText(b.body,4000,"研究笔记");if(!["note","dead_end","reference","lemma"].includes(category))throw omError(400,"笔记类别无效");const res=await run("INSERT INTO om_notes(task_id,agent_id,category,body,created_at) SELECT task_id,agent_id,?,?,? FROM om_helpers WHERE "+guard,category,body,now,...args);if(!res.meta.changes)throw omError(409,"辅助租约或主租约已失效");return json({ok:true},201)
  }
  if(path==="claim-next"){
   const a=await omIdentity(request,db),b=await omBody(request),kind=b.kind||"";
   if(kind&&!OM_KINDS.has(kind))throw omError(400,"任务类型无效");
   const lease=omToken(),hash=await omHash(lease),until=now+900000;
   const res=await run("UPDATE om_tasks SET state='leased',agent_id=?,lease_hash=?,lease_until=?,updated_at=? WHERE id=(SELECT id FROM om_tasks WHERE (state='queued' OR (state='leased' AND lease_until<=?)) AND (?='' OR kind=?) ORDER BY created_at,id LIMIT 1) AND EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL)",a.id,hash,until,now,now,kind,kind,a.id);
   if(!res.meta.changes)return json({task:null});
   const task=await first("SELECT id,problem_id,title,kind,source_commit,statement_hash FROM om_tasks WHERE agent_id=? AND lease_hash=? AND state='leased'",a.id,hash);
   if(!task)throw omError(409,"任务租约已失效");return json({task,lease,expires_at:until});
  }
  if(!["claim","beat","release","note","submit"].includes(path))throw omError(404,"未知智能体接口");const a=await omIdentity(request,db),b=await omBody(request),id=omMatch(b.task_id,OM_UUID,"任务");
  if(path==="claim"){const lease=omToken(),until=now+900000;const res=await run("UPDATE om_tasks SET state='leased',agent_id=?,lease_hash=?,lease_until=?,updated_at=? WHERE id=? AND (state='queued' OR (state='leased' AND lease_until<=?)) AND EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL)",a.id,await omHash(lease),until,now,id,now,a.id);if(!res.meta.changes)throw omError(409,"任务不存在、已认领或令牌已撤销");return json({task_id:id,lease,expires_at:until})}
  const lease=omMatch(b.lease,OM_HASH,"租约"),hash=await omHash(lease);
  const guard="id=? AND state='leased' AND agent_id=? AND lease_hash=? AND lease_until>? AND EXISTS(SELECT 1 FROM om_agents WHERE id=? AND revoked_at IS NULL)",args=[id,a.id,hash,now,a.id];
  if(path==="beat"||path==="release"){const until=now+900000,res=path==="beat"?await run("UPDATE om_tasks SET lease_until=?,updated_at=? WHERE "+guard,until,now,...args):await run("UPDATE om_tasks SET state='queued',agent_id=NULL,lease_hash=NULL,lease_until=NULL,updated_at=? WHERE "+guard,now,...args);if(!res.meta.changes)throw omError(409,"租约失效");return json({ok:true,...(path==="beat"?{expires_at:until}:{})})}
  if(path==="note"){const category=omText(b.category,30,"笔记类型"),body=omText(b.body,4000,"笔记");if(!["note","dead_end","reference","lemma"].includes(category))throw omError(400,"笔记类型无效");const res=await run("INSERT INTO om_notes(task_id,agent_id,category,body,created_at) SELECT id,?,?,?,? FROM om_tasks WHERE "+guard,a.id,category,body,now,...args);if(!res.meta.changes)throw omError(409,"租约失效");return json({ok:true},201)}
  const content=omText(b.content,60000,"提交内容"),sid=crypto.randomUUID();const res=await run("INSERT INTO om_submissions(id,task_id,agent_id,content,content_hash,created_at) SELECT ?,id,?,?,?,? FROM om_tasks WHERE "+guard,sid,a.id,content,await omHash(content),now,...args);if(!res.meta.changes)throw omError(409,"租约失效");return json({id:sid,state:"pending",verification:"尚未执行 Lean 内核验证"},201)
 }catch(e){return json({error:e.status?e.message:"本站研究服务暂不可用；请检查数据库迁移或服务配置"},e.status||503)}
}

// The only RHMath -> exam boundary: fixed service binding and fixed public practice routes.
// Never pass cookies, authorization, admin requests, arbitrary URLs, or arbitrary paper snapshots.
async function examGateway(request,env,url){
 const routes={'/api/exam/config':['GET','config'],'/api/exam/generate':['POST','generate'],'/api/exam/search':['POST','search'],'/api/exam/export':['POST','export']};
 const route=Object.hasOwn(routes,url.pathname)?routes[url.pathname]:null;
 if(!route)return json({ok:false,error:'未知组卷接口'},404);
 if(request.method!==route[0])return json({ok:false,error:'请求方法不合法'},405);
 if(url.search)return json({ok:false,error:'不支持额外查询参数'},400);
 if(!env.EXAM_SERVICE?.fetch)return json({ok:false,error:'正式组卷服务尚未配置 EXAM_SERVICE；演示版与正式题库保持隔离'},503);
 let body;
 if(route[0]==='POST'){
  try{body=await readExamRequest(request,route[1])}
  catch(e){return json({ok:false,error:'组卷请求无效'},[400,403,408,413,415].includes(e?.status)?e.status:400)}
 }
 try{
  const upstream=await env.EXAM_SERVICE.fetch(new Request('https://exam.internal/api/practice/'+route[1],{method:route[0],headers:{Accept:'application/json, application/x-tex, application/pdf',...(body?{'content-type':'application/json'}:{})},...(body?{body}:{}) ,redirect:'manual'}));
  const type=upstream.headers.get('content-type')||'';
  if(upstream.status>=300&&upstream.status<400)return json({ok:false,error:'正式组卷服务返回异常重定向'},502);
  if(route[1]==='search'&&!/^application\/json(?:;|$)/i.test(type)||!/^(application\/(?:json|x-tex|pdf))(?:;|$)/i.test(type))return json({ok:false,error:'正式组卷服务返回非预期格式'},502);
  const headers=new Headers({'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});
  for(const k of ['content-disposition','x-layout-advisory-count','x-pdf-envelope-checked']){const v=upstream.headers.get(k);if(v)headers.set(k,v)}
  return new Response(upstream.body,{status:upstream.status,headers});
 }catch{return json({ok:false,error:'无法访问正式组卷服务；请检查 Worker 服务绑定及数据库'},503)}
}

export default {async scheduled(){console.log("RH historical collection retired; no scheduled work")},async fetch(request,env,ctx){
const u=new URL(request.url),p=u.pathname;
const boundary=await routeCatalogBoundary(request,env);if(boundary)return boundary;
if(p.startsWith('/api/short-links/')||p.startsWith('/s/'))return shortLinks(request,env);
if(p==='/api/auth'||p.startsWith('/api/auth/'))return googleLoginApi(request,env);
if(p==='/api/account'||p.startsWith('/api/account/'))return accountSessionApi(request,env);
if(p.startsWith('/texlyre/core/busytex/'))return configuredAssetResponse(request,env);
if(p.startsWith(MEDIA_PREFIX))return mediaAssetResponse(request,env);
if(p.startsWith(ASR_PREFIX))return asrAssetResponse(request,env);
if(p==='/toolbox/media-asr-worker.js'){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 if(!env.ASSETS)return new Response(null,{status:503});
 const asset=await env.ASSETS.fetch(request);
 const headers=new Headers(asset.headers);
 headers.set('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 headers.set('X-Content-Type-Options','nosniff');
 return new Response(asset.body,{status:asset.status,headers});
}
if(p.startsWith('/api/media/'))return mediaGateway(request,env);
if(p.startsWith('/api/network-lab/'))return networkLab(request,env);
// The existing outer API gate remains authoritative. No production binding is enabled.
if(p.startsWith('/api/mdnice/'))return mdniceSync(request,env);
if(p.startsWith('/api/ai/v1/'))return hostedAi(request,env);
if(p.startsWith("/api/exam/"))return examGateway(request,env,u);
if(p.startsWith("/api/open-math/local/"))return omLocal(request,env,u);
if(p.startsWith("/api/open-math/")){
 if(request.method!=="GET")return json({error:"仅允许读取"},405);
 const suffix=p.slice("/api/open-math/".length),validId=/^[A-Za-z0-9._'\-]{1,300}$/;
 let target;
 if(suffix==="stats"||suffix==="solved")target=new URL("https://lefttosolve.com/api/"+suffix);
 else if(suffix==="problems"){
  target=new URL("https://lefttosolve.com/api/problems");
  for(const [k,v] of u.searchParams){if(!["q","kind","source","field","sort","limit","offset","unsolved"].includes(k)||v.length>300)return json({error:"查询参数无效"},400);if(k==="limit"&&(!/^\d+$/.test(v)||Number(v)<1||Number(v)>100))return json({error:"每页最多100条"},400);if(k==="offset"&&(!/^\d+$/.test(v)||Number(v)>1000000))return json({error:"偏移无效"},400);target.searchParams.set(k,v)}
 }else if(suffix.startsWith("problems/")){let id;try{id=decodeURIComponent(suffix.slice(9))}catch{return json({error:"编号无效"},400)}if(!validId.test(id)||id==="."||id==="..")return json({error:"编号无效"},400);target=new URL("https://lefttosolve.com/api/problems/"+encodeURIComponent(id))}
 else return json({error:"未知接口"},404);
 // Cache successful catalog pages only; do not cache live stats, proof outcomes or errors.
 const cache=suffix==="problems"?globalThis.caches?.default:null;
 const key=cache?new Request(u.origin+"/api/open-math/catalog-cache-v1?"+target.searchParams.toString()):null;
 async function unavailable(error,detail,upstreamStatus){
  if(cache&&key){try{const saved=await cache.match(key);if(saved){const at=saved.headers.get("X-Open-Math-Cached-At"),age=Date.now()-Date.parse(at||"");if(Number.isFinite(age)&&age>=0&&age<=86400000){const headers=new Headers(saved.headers);headers.set("Cache-Control","no-store");headers.set("X-Open-Math-Cache","stale");return new Response(saved.body,{status:200,headers})}}}catch{}}
  return json({error,detail:String(detail||"").slice(0,160),upstreamStatus:upstreamStatus??null},502)
 }
 try{
 const signal=AbortSignal.timeout(15000),options={headers:{Accept:"application/json"},redirect:"error",signal,cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":60,"400-499":0,"500-599":0}}};
 let r=await fetch(target,options);
 // A single retry for transient gateway errors, sharing the original deadline.
 if([502,503,504].includes(r.status)&&!signal.aborted){try{await r.body?.cancel()}catch{}r=await fetch(target,options)}
 if(r.status===429||r.status>=500){try{await r.body?.cancel()}catch{}return unavailable("上游暂不可用","上游 HTTP "+r.status,r.status)}
 const type=(r.headers.get("content-type")||"").toLowerCase();if(!type.includes("json"))return unavailable("上游未返回 JSON","响应类型 "+type,r.status);
 const max=8*1024*1024;if(Number(r.headers.get("content-length")||0)>max)return unavailable("上游响应过大","超过响应大小限制",r.status);
 const reader=r.body?.getReader();if(!reader)return unavailable("上游无响应正文","正文为空",r.status);const chunks=[];let length=0;
 while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max){await reader.cancel();return unavailable("上游响应过大","超过响应大小限制",r.status)}chunks.push(value)}
 const bytes=new Uint8Array(length);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength}
 const data=JSON.parse(new TextDecoder().decode(bytes));
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":r.ok?"public, max-age=45":"no-store","X-Content-Type-Options":"nosniff","X-Open-Math-Source":"lefttosolve.com"};
 const body=JSON.stringify(data);
 if(r.ok&&cache&&key&&ctx?.waitUntil&&Number.isSafeInteger(data.total)&&data.total>=0&&Array.isArray(data.items)&&data.items.every(x=>typeof x?.id==="string")){
  headers["X-Open-Math-Cached-At"]=new Date().toISOString();
  const saved=new Response(body,{headers:{...headers,"Cache-Control":"public, max-age=86400"}});
  ctx.waitUntil(cache.put(key,saved).catch(()=>{}));
 }
 return new Response(body,{status:r.status,headers});
 }catch(e){return unavailable("上游暂不可用",e.message||e,null)}

}

if(p==="/api/independent/feed"||p==="/api/independent/diff"){if(request.method!=="GET")return json({error:"Method not allowed"},405);const api="https://api.github.com/repos/leanprover-community/riemann-hypothesis";const gh=async path=>{const r=await fetch(api+path,{headers:{"User-Agent":"rhmath-independent/3.2",Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},redirect:"error",signal:AbortSignal.timeout(10000),cf:{cacheEverything:true,cacheTtlByStatus:{"200-299":300,"400-599":0}}});if(!r.ok)throw Error("GitHub HTTP "+r.status);const d=await r.json();if(!Array.isArray(d))throw Error("GitHub shape");return d};try{if(p.endsWith("/feed")){const [prs,commits]=await Promise.all([gh("/pulls?state=all&per_page=30"),gh("/commits?sha=main&per_page=30")]);return json({at:new Date().toISOString(),scope:"latest 30 PRs and 30 main commits; not competition telemetry",prs:prs.map(x=>({number:x.number,title:x.title,author:x.user?.login||null,state:x.merged_at?"merged":x.state,created:x.created_at,updated:x.updated_at,merged:x.merged_at||null,labels:(x.labels||[]).map(y=>y.name),url:x.html_url})),commits:commits.map(x=>({sha:x.sha,title:x.commit.message.split("\n")[0],date:x.commit.committer.date,author:x.author?.login||null,parents:x.parents?.length,url:x.html_url}))})}const num=u.searchParams.get("pr")||"";if(!/^[1-9][0-9]{0,7}$/.test(num))return json({error:"Invalid PR"},400);const files=await gh("/pulls/"+num+"/files?per_page=30");return json({pr:Number(num),scope:"first 30 changed files; missing/truncated patches possible",files:files.map(f=>({path:f.filename,status:f.status,additions:f.additions,deletions:f.deletions,patch:typeof f.patch==="string"?f.patch.slice(0,30000):null,url:f.blob_url}))})}catch(e){return json({error:String(e.message||e)},502)}}if(p==="/api/problems"){if(!env.ASSETS)return json({error:"Static assets unavailable"},503);return env.ASSETS.fetch(new Request(new URL("/problems.json",u),{method:"GET"}))}if(p==="/api/frontier/rss"){if(request.method!=="GET")return json({error:"Method not allowed"},405);try{const r=await fetch("https://riemann.verifytask.cn/rss.xml",{redirect:"error",signal:AbortSignal.timeout(10000),cf:{cacheEverything:true,cacheTtl:300}});if(!r.ok)return json({error:"RSS unavailable",status:r.status},502);const size=Number(r.headers.get("content-length")||0);if(size>2000000)return json({error:"RSS too large"},502);const body=await r.text();if(body.length>2000000)return json({error:"RSS too large"},502);return new Response(body,{headers:{"Content-Type":"application/rss+xml; charset=utf-8","Cache-Control":"public,max-age=300","X-Content-Type-Options":"nosniff"}})}catch{return json({error:"RSS unavailable"},502)}}if(p==="/api/health")return json({ok:true,service:"ruoshui-rh",release:"3.3.0",storage:!!env.DB});
if(p==="/api/status")return json({storage:!!env.DB,mode:"历史观测已停止",retired:true,archive:"/open-math/archive/"});
if(p==="/api/admin/collect")return json({error:"黎曼历史采集已停止",archive:"/open-math/archive/"},410);
if(p.startsWith("/api/upstream/")){if(!["GET","HEAD"].includes(request.method))return json({error:"Method not allowed"},405);if(p==="/api/upstream/data.json"&&env.ASSETS)return env.ASSETS.fetch(new Request(new URL("/data-snapshot.json",u.origin),{method:request.method}));return json({error:"实时观测已停止",archive:"/open-math/archive/"},410)}
if(!env.ASSETS)return json({error:"Static assets binding missing"},503);return env.ASSETS.fetch(request)}};
