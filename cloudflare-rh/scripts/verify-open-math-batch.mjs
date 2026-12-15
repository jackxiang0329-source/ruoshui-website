// Administrator-operated bounded batch verification. No harness is constructed from agent content.
import {readFile,writeFile,mkdtemp,rm,realpath} from "node:fs/promises";
import {join,dirname,resolve,relative,isAbsolute} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
import {productionOrigin} from "./sync-open-math-discovery.mjs";
const sha=s=>createHash("sha256").update(s).digest("hex");
const hash=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40,64}$/,image=/^(?:[a-z0-9][a-z0-9./:_-]*@)?sha256:[a-f0-9]{64}$/,id=/^[A-Za-z0-9._'-]{1,300}$/,uuid=/^[a-f0-9-]{36}$/;
function validate(config){
 assert.equal(config.schema,1);assert.ok(image.test(config.image_digest));assert.ok(typeof config.operator==="string"&&config.operator.trim()&&config.operator.length<=80);
 assert.ok(Array.isArray(config.targets)&&config.targets.length>0&&config.targets.length<=1000);
 const seen=new Set();
 for(const x of config.targets){assert.ok(id.test(x.problem_id)&&x.problem_id!=="."&&x.problem_id!==".."&&commit.test(x.source_commit)&&hash.test(x.statement_hash)&&hash.test(x.harness_hash));assert.ok(typeof x.harness==="string"&&x.harness.endsWith(".lean")&&!isAbsolute(x.harness)&&!x.harness.split(/[\\/]/).includes(".."));assert.ok(typeof x.reviewer==="string"&&x.reviewer.trim()&&x.reviewed===true);const key=[x.problem_id,x.source_commit,x.statement_hash].join(":");assert.ok(!seen.has(key));seen.add(key)}
}
function checkJob(job,item,target){
 for(const field of ["submission_id","content_hash","problem_id","source_commit","statement_hash","kind"])assert.equal(job[field],item[field],field);
 for(const field of ["problem_id","source_commit","statement_hash","harness_hash"])assert.equal(job[field],target[field],field);
 assert.ok(uuid.test(job.submission_id)&&hash.test(job.content_hash)&&typeof job.content==="string"&&sha(job.content)===job.content_hash);
}
function checkReport(report,job,config){
 for(const field of ["submission_id","content_hash","source_commit","statement_hash","harness_hash"])assert.equal(report[field],job[field]);
 assert.equal(report.image_digest,config.image_digest);assert.equal(report.operator,config.operator);
 assert.ok(["compiled","failed","timeout","policy_rejected","runner_error"].includes(report.status));assert.ok(typeof report.report==="string"&&Array.isArray(report.axioms));
}
const {values:v}=parseArgs({options:{registry:{type:"string"},limit:{type:"string",default:"10"},"self-test":{type:"boolean"},"dry-run":{type:"boolean"},"execute":{type:"boolean"},"retry-failed":{type:"boolean"}}});
if(v["self-test"]){
 const x={problem_id:"Example.test",source_commit:"a".repeat(40),statement_hash:"b".repeat(64),harness_hash:"c".repeat(64),harness:"example.lean",reviewer:"Reviewer",reviewed:true};
 const cfg={schema:1,image_digest:"sha256:"+"d".repeat(64),operator:"Runner",targets:[x]};validate(cfg);assert.throws(()=>validate({...cfg,targets:[x,x]}));assert.throws(()=>validate({...cfg,targets:[{...x,harness:"../evil.lean"}]}));
 const job={...x,submission_id:"0".repeat(36),kind:"proof",content:"trivial",content_hash:sha("trivial")};checkJob(job,job,x);assert.throws(()=>checkJob({...job,content:"sorry"},job,x));assert.throws(()=>checkJob({...job,statement_hash:"0".repeat(64)},job,x));checkReport({...job,image_digest:cfg.image_digest,operator:cfg.operator,status:"compiled",report:"fixture",axioms:[]},job,cfg);assert.throws(()=>checkReport({...job,image_digest:"wrong"},job,cfg));console.log("Trusted verification batch fixtures passed (no Lean execution)");process.exit(0)
}
if(v.execute&&v["dry-run"]||v["retry-failed"]&&!v.execute)throw Error("Explicit execution required for failed retry; dry run is read only");
if(!v.execute&&!v["dry-run"]){console.log("No network or runner execution; choose --dry-run or --execute explicitly");process.exit(0)}
if(!v.registry)throw Error("Use --registry <reviewed manifest.json> --dry-run or --execute");
const n=Number(v.limit);if(!Number.isInteger(n)||n<1||n>100)throw Error("Limit must be 1..100");
const origin=productionOrigin(process.env.OM_SERVICE_ORIGIN);
if(v.execute)assert.equal(process.env.OM_VERIFY_EXECUTE_CONFIRM,"rhmath.pages.dev:0009:reviewed-registry","Explicit production verification confirmation required");
const token=process.env.OM_ADMIN_TOKEN;
if(!token||token.length<16)throw Error("Set administrator token only in trusted environment");
const registry=await realpath(v.registry),root=dirname(registry),config=JSON.parse(await readFile(registry,"utf8"));validate(config);
const targets=[];for(const x of config.targets){const path=await realpath(resolve(root,x.harness)),rel=relative(root,path);if(rel.startsWith("..")||isAbsolute(rel))throw Error("Harness escapes reviewed registry");const h=await readFile(path,"utf8");if(h.length>250000||sha(h)!==x.harness_hash)throw Error("Reviewed harness hash mismatch "+x.problem_id);targets.push({x,h})}
async function api(path,body){
 const r=await fetch(new URL("/api/open-math/local/"+path,origin),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("Service returned HTTP "+r.status+" for "+path.split("?")[0]);return r.json()
}
const health=await api("health");assert.ok(health.ok===true&&health.storage===true&&health.schema==="0009","Production research schema not ready");
const tmp=await mkdtemp(join(tmpdir(),"om-batch-")),verifier=fileURLToPath(new URL("./verify-open-math.mjs",import.meta.url));
let processed=0;const stats={compiled:0,failed:0,timeout:0,policy_rejected:0,runner_error:0,planned:0};
try{
 for(const {x,h} of targets){
  if(processed>=n)break;
  const q=new URLSearchParams({problem:x.problem_id,commit:x.source_commit,statement_hash:x.statement_hash,harness_hash:x.harness_hash,image_digest:config.image_digest,limit:String(n-processed)});
  const d=await api("admin/verification-queue?"+q);
  for(const item of d.items){
   if(processed>=n)break;processed++;
   if(v["dry-run"]){stats.planned++;continue}
   const job=await api("admin/verification-job?"+new URLSearchParams({id:item.submission_id,harness_hash:x.harness_hash}));checkJob(job,item,x);
   const jf=join(tmp,"job.json"),hf=join(tmp,"target.lean"),rf=join(tmp,"report.json");
   await rm(rf,{force:true});await writeFile(jf,JSON.stringify(job),{mode:0o600});await writeFile(hf,h,{mode:0o600});
   // Do not expose administrator credentials to the child process.
   const clean=Object.fromEntries(["PATH","HOME","TMPDIR","LANG","LC_ALL","DOCKER_HOST","DOCKER_CONTEXT","DOCKER_CONFIG","XDG_RUNTIME_DIR","SYSTEMROOT","SystemRoot","TEMP","TMP"].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
   const res=spawnSync(process.execPath,[verifier,"--job",jf,"--harness",hf,"--image",config.image_digest,"--operator",config.operator,"--out",rf],{env:clean,stdio:"inherit",timeout:120000});
   if(res.error)throw res.error;const report=JSON.parse(await readFile(rf,"utf8"));checkReport(report,job,config);
   if(res.status!==(report.status==="compiled"?0:1))throw Error("Verifier exit status inconsistent");
   await api("admin/verification",report);stats[report.status]++;
   if(v["retry-failed"]&&["failed","policy_rejected"].includes(report.status)){const retry=await api("admin/retry-failed",{submission_id:job.submission_id,harness_hash:job.harness_hash,image_digest:config.image_digest});if(retry.requeued===true)stats.requeued=(stats.requeued||0)+1}
  }
 }
 console.log("VERIFICATION_BATCH "+JSON.stringify(stats));
}finally{await rm(tmp,{recursive:true,force:true})}
