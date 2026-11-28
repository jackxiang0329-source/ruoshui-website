#!/usr/bin/env node
// 独立运行器构建与端到端 smoke test；仅管理员显式运行，不自动发布镜像。
import {spawnSync} from "node:child_process";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash,randomUUID} from "node:crypto";
import assert from "node:assert/strict";
const base=process.env.OM_LEAN_BASE_IMAGE,checksum=process.env.OM_LEAN_ARCHIVE_SHA256;
if(!/^[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}$/.test(base||"")||!/^[a-f0-9]{64}$/.test(checksum||""))throw Error("需要可信固定 OM_LEAN_BASE_IMAGE 与 OM_LEAN_ARCHIVE_SHA256；不能猜测校验值");
const context=fileURLToPath(new URL("../lean-runner/",import.meta.url));
const run=(cmd,args,opts={})=>{const r=spawnSync(cmd,args,{stdio:"inherit",...opts});if(r.error)throw r.error;if(r.status!==0)throw Error(cmd+" 失败："+r.status);return r};
const tag="rhmath-lean-smoke:"+randomUUID();
const tmp=await mkdtemp(join(tmpdir(),"om-lean-smoke-"));
const hash=s=>createHash("sha256").update(s,"utf8").digest("hex");
try{
 run("docker",["build","--platform","linux/amd64","--build-arg","BASE_IMAGE="+base,"--build-arg","LEAN_ARCHIVE_SHA256="+checksum,"--tag",tag,context]);
 const image=run("docker",["image","inspect","--format","{{.Id}}",tag],{stdio:["ignore","pipe","inherit"],encoding:"utf8"}).stdout.trim();
 assert.match(image,/^sha256:[a-f0-9]{64}$/);
 const verifier=fileURLToPath(new URL("./verify-open-math.mjs",import.meta.url));
 const h="import Mathlib\ntheorem om_target : True := by\n  __OM_TACTICS__\n#print axioms om_target\n";
 const ax="import Mathlib\naxiom extra_axiom : False\ntheorem om_target : False := by\n  __OM_TACTICS__\n#print axioms om_target\n";
 for(const [name,harness,content,expected] of [["valid",h,"trivial","compiled"],["invalid",h,"exact False.elim","failed"],["sorry",h,"sorry","policy_rejected"],["extra-axiom",ax,"exact extra_axiom","policy_rejected"]]){
  const job={submission_id:randomUUID(),content,content_hash:hash(content),statement_hash:hash("SMOKE TEST ONLY "+name),source_commit:"0".repeat(40),harness_hash:hash(harness)};
  const jobFile=join(tmp,"job.json"),hFile=join(tmp,"reviewed.lean"),out=join(tmp,"report.json");
  await writeFile(jobFile,JSON.stringify(job));await writeFile(hFile,harness);
  const r=spawnSync(process.execPath,[verifier,"--job",jobFile,"--harness",hFile,"--image",image,"--operator","CI smoke test","--out",out],{stdio:"inherit",timeout:120000});
  if(r.error)throw r.error;
  const report=JSON.parse(await readFile(out,"utf8"));
  assert.equal(report.status,expected,name+"：状态不符");
  assert.equal(r.status,expected==="compiled"?0:1,name+"：退出码不符");
  console.log("真实 Lean 容器测试："+name+" → "+expected)
 }
 console.log(JSON.stringify({image,tag,mathlib:"c44e0c8ee63ca166450922a373c7409c5d26b00b",smokeTests:4,scope:"仅本机隔离环境，非任何研究问题的证明"},null,2))
}finally{await rm(tmp,{recursive:true,force:true})}
