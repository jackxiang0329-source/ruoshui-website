// 管理员离线验证器；可信 harness 须独立审阅，不从提交中构造目标命题。
import {readFile,writeFile,mkdtemp,rm,chmod} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {parseArgs} from "node:util";
const {values:v}=parseArgs({options:{job:{type:"string"},harness:{type:"string"},image:{type:"string"},out:{type:"string",default:"verification-report.json"},operator:{type:"string"},help:{type:"boolean"},"self-test":{type:"boolean"}}});
const digest=s=>createHash("sha256").update(s,"utf8").digest("hex");
const hashRe=/^[a-f0-9]{64}$/,shaRe=/^[a-f0-9]{40,64}$/,uuidRe=/^[a-f0-9-]{36}$/,imageRe=/^(?:[a-z0-9][a-z0-9./:_-]*@)?sha256:[a-f0-9]{64}$/;
const marker="  __OM_TACTICS__";
const tacticRe=/^(?:intro|intros|rintro|exact|apply|refine|constructor|left|right|assumption|rfl|trivial|simp|simpa|rw|rwa|norm_num|ring|ring_nf|linarith|nlinarith|omega|positivity|decide|contradiction|exfalso|symm|trans|congr|use|have|show|change|cases|rcases|induction|rename_i|subst|push_neg|by_contra|by_cases|aesop)(?:\s|$)/u;
const banned=/(?:\b(?:sorry|sorryAx|admit|axiom|unsafe|opaque|partial|mutual|import|namespace|section|end|theorem|lemma|def|macro|elab|run_tac|run_cmd|native_decide|set_option|initialize|attribute|syntax|include|omit|universe|variable|open|export|extern|eval|IO|System|Lean)\b|--|\/-| -\/|[#\x60"';{}]|[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069])/u;
function tactics(s){
 if(typeof s!=="string"||!s.trim()||s.length>60000||banned.test(s.replace(/\r\n/g,"\n")))throw Error("提交不是受限 tactic 片段，或包含禁止的命令/字符");
 const lines=s.replace(/\r\n/g,"\n").split("\n").filter(x=>x.trim());
 if(lines.length>1000)throw Error("证明行数超限");
 for(const line of lines){const t=line.trim();if(!tacticRe.test(t))throw Error("不支持的 tactic："+t.slice(0,70));if(!/^[\p{L}\p{N}\p{M}_\s.,:()[\]⟨⟩⟪⟫∧∨¬≤≥≠=+\-*/^<>→←↔∀∃∈∉⊆⊂∪∩∅ℕℤℚℝℂλ·!?|]*$/u.test(t))throw Error("包含不受支持的证明字符")}
 return lines.map(x=>"  "+x.trim()).join("\n")
}
function assemble(h,s){
 if(typeof h!=="string"||h.length>250000||h.split(marker).length!==2||!h.includes("theorem om_target")||!h.includes("#print axioms om_target"))throw Error("可信 harness 缺少唯一标记、目标定理或公理输出");
 return h.replace(marker,tactics(s))
}
function axioms(log){
 const m=[...log.matchAll(/'om_target' depends on axioms:\s*\[([^\]]*)\]/g)];
 const no=[...log.matchAll(/'om_target' does not depend on any axioms/g)];
 if(m.length===1&&no.length===0)return m[0][1].split(",").map(x=>x.trim()).filter(Boolean);
 if(m.length===0&&no.length===1)return [];
 return null
}
const allowed=new Set(["propext","Classical.choice","Quot.sound"]);
function evaluate(exit,log,timed){
 if(timed)return {status:"timeout",axioms:[]};
 // Docker startup, missing image, signal, OOM and setup errors are infrastructure
 // failures, not evidence against the candidate. Only a real Lean source
 // diagnostic with its normal failure exit may enter the mathematical retry queue.
 if(exit!==0)return {status:exit===1&&/(?:^|[\r\n])(?:\/input\/)?Target\.lean:\d+:\d+: error:/.test(log)?"failed":"runner_error",axioms:[]};
 if(/(?:warning:.*(?:sorry|admit)|error:)/i.test(log))return {status:"policy_rejected",axioms:[]};
 const a=axioms(log);if(a===null||a.some(x=>!allowed.has(x)))return {status:"policy_rejected",axioms:a||[]};
 return {status:"compiled",axioms:a}
}
if(v["self-test"]){
 const assert=(await import("node:assert/strict")).default;
 const h="import Mathlib\ntheorem om_target : True := by\n"+marker+"\n#print axioms om_target";
 assert.ok(assemble(h,"trivial").includes("  trivial"));
 for(const bad of ["sorry","exact sorry","exact sorryAx True false","exact by run_tac","exact native_decide","exact True.intro\naxiom evil : False","exact True.intro\n#print axioms om_target","exact True.intro -- comment"])assert.throws(()=>tactics(bad));
 assert.equal(evaluate(0,"'om_target' does not depend on any axioms",false).status,"compiled");
 assert.equal(evaluate(0,"'om_target' depends on axioms: [propext, Classical.choice, Quot.sound]",false).status,"compiled");
 assert.equal(evaluate(0,"'om_target' depends on axioms: [sorryAx]",false).status,"policy_rejected");
 assert.equal(evaluate(0,"",false).status,"policy_rejected");
 assert.equal(evaluate(0,"'om_target' does not depend on any axioms\n'om_target' does not depend on any axioms",false).status,"policy_rejected");
 assert.ok(assemble(h,"intro h\r\nexact h").includes("  intro h\n  exact h"));
 assert.equal(evaluate(0,"",true).status,"timeout");
 for(const code of [64,125,126,127,137,143,null,-1])assert.equal(evaluate(code,"/input/Target.lean:3:2: error: fixture",false).status,"runner_error");
 assert.equal(evaluate(1,"lake: missing dependencies",false).status,"runner_error");
 assert.equal(evaluate(1,"/input/Target.lean:3:2: error: type mismatch",false).status,"failed");
 assert.equal(evaluate(1,"Target.lean:3:2: error: type mismatch",false).status,"failed");
 assert.equal(evaluate(1,"docker: Error response from daemon",false).status,"runner_error");
 console.log("受限 tactic、公理解析及 fail-closed 自测通过（未执行 Lean）");process.exit(0)
}
if(v.help||!v.job||!v.harness||!v.image||!v.operator){console.log("用法：node cloudflare-rh/scripts/verify-open-math.mjs --job job.json --harness reviewed.lean --image registry/name@sha256:... --operator 审核人 --out report.json");process.exit(v.help?0:1)}
if(!imageRe.test(v.image))throw Error("必须指定固定 sha256 镜像摘要，禁止可变标签");
const job=JSON.parse(await readFile(v.job,"utf8")),h=await readFile(v.harness,"utf8");
if(!uuidRe.test(job.submission_id||"")||!hashRe.test(job.content_hash||"")||!hashRe.test(job.statement_hash||"")||!shaRe.test(job.source_commit||"")||typeof job.content!=="string"||digest(job.content)!==job.content_hash)throw Error("提交包格式或内容哈希不符");
if(job.harness_hash!==digest(h))throw Error("harness 未通过管理员绑定的摘要");
if(v.operator.length>80||!v.operator.trim())throw Error("审核人字段无效");
const report={submission_id:job.submission_id,content_hash:job.content_hash,statement_hash:job.statement_hash,source_commit:job.source_commit,harness_hash:digest(h),image_digest:v.image,operator:v.operator,status:"runner_error",axioms:[],report:"",created_at:new Date().toISOString()};
let dir;
try{
 let source;try{source=assemble(h,job.content)}catch(e){report.status="policy_rejected";report.report=e.message}
 if(source){
  dir=await mkdtemp(join(tmpdir(),"om-lean-"));await chmod(dir,0o755);await writeFile(join(dir,"Target.lean"),source,{mode:0o644});
  const name="om-lean-"+randomUUID(),args=["run","--pull=never","--rm","--name",name,"--network=none","--read-only","--cap-drop=ALL","--security-opt=no-new-privileges","--pids-limit=128","--memory=2g","--memory-swap=2g","--cpus=2","--user=65534:65534","--tmpfs","/tmp:rw,noexec,nosuid,size=128m","--mount","type=bind,source="+resolve(dir)+",target=/input,readonly","--entrypoint","/usr/local/bin/om-check",v.image,"/input/Target.lean"];
  const result=await new Promise(resolveRun=>{
   const p=spawn("docker",args,{stdio:["ignore","pipe","pipe"]});let log="",timed=false,finished=false,overflow=false;
   const add=b=>{if(log.length>=80000){overflow=true;return}const text=b.toString("utf8");if(log.length+text.length>80000)overflow=true;log+=text.slice(0,80000-log.length)};
   p.stdout.on("data",add);p.stderr.on("data",add);
   const timer=setTimeout(()=>{timed=true;const stop=spawn("docker",["kill",name],{stdio:"ignore"});stop.on("error",()=>{});stop.unref();p.kill("SIGKILL")},90000);
   const finish=x=>{if(finished)return;finished=true;clearTimeout(timer);resolveRun({log,timed,overflow,...x})};
   p.on("error",e=>finish({error:e.message,exit:-1}));p.on("close",code=>finish({exit:code}))
  });
  const verdict=result.error?{status:"runner_error",axioms:[]}:result.timed?{status:"timeout",axioms:[]}:result.overflow||result.log.length>40000?{status:"runner_error",axioms:[]}:evaluate(result.exit,result.log,result.timed);
  Object.assign(report,verdict,{report:(result.error||result.log||"无运行日志").slice(0,40000)})
 }
}catch(e){report.status="runner_error";report.report=String(e.message||e).slice(0,40000)}finally{if(dir)await rm(dir,{recursive:true,force:true})}
await writeFile(v.out,JSON.stringify(report,null,2)+"\n",{mode:0o600});
console.log("核验报告："+report.status+"。编译通过仅针对已审核 harness，不代表原始猜想成立。");
if(report.status!=="compiled")process.exitCode=1;
