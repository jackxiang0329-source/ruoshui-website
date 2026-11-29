// Report finite V1.0 acceptance gates; normal development builds may remain incomplete.
import {readFile,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const read=async p=>JSON.parse(await readFile(p,"utf8"));
const root="cloudflare-rh/",pub=root+"public/",out="dist-rh/";
const [catalog,typed,known,rel,proofs,scripts,manifest,drafts,dedup,queue]=await Promise.all([
 pub+"open-math-local-targets.json",pub+"open-math-candidate-evidence.json",pub+"open-math-known-evidence.json",pub+"open-math-relation-evidence.json",root+"lean-runner/KnownTargetProofs.json",root+"lean-runner/TargetRelations.json",pub+"open-math-text/manifest.json",pub+"open-math-text/zh-drafts.json",out+"open-math-source-dedup.json",out+"open-math-translation-queue.json"
].map(read));
const sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const targets=new Map(catalog.targets.map(x=>[x.id,x]));assert.equal(targets.size,catalog.targets.length);
const normalized=new Set(catalog.targets.map(x=>x.leanType.normalize("NFC").trim()));
const types=new Set(typed.rows.map(x=>x.id));assert.equal(types.size,typed.rows.length);
for(const e of typed.rows){assert.equal(e.leanTypeSha256,sha(targets.get(e.id).leanType));assert.equal(e.status,"candidate-typechecked")}
assert.equal(drafts.rows.length,drafts.total);assert.equal(queue.total,manifest.total);assert.equal(queue.drafts,drafts.total);
const eq=rel.rows.filter(x=>x.relation==="iff"),parent=new Map([...targets.keys()].map(id=>[id,id]));
function find(id){assert.ok(parent.has(id));while(parent.get(id)!==id)id=parent.get(id);return id}
for(const e of eq){const a=find(e.left),b=find(e.right);if(a!==b)parent.set(b,a)}
const groups=new Map();for(const id of targets.keys()){const key=find(id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(id)}
const researchGroups=[...groups.values()].filter(ids=>ids.some(id=>targets.get(id).category==="open-candidate")).length;
const gates=[
 {id:"target-count",label:"独立数学目标（不重复计入已证等价类）",current:groups.size,required:600,pass:groups.size>=600&&normalized.size===targets.size},
 {id:"text-audit",label:"固定来源结构审计",current:queue.rows.length,required:manifest.total,pass:queue.rows.length===manifest.total},
 {id:"translation",label:"固定来源中文译稿覆盖",current:drafts.total,required:manifest.total,pass:drafts.total===manifest.total},
 {id:"context-review",label:"已识别高风险来源语境复审",current:dedup.contextReview.reviewed,required:dedup.contextReview.reviewed+dedup.contextReview.pending,pass:dedup.contextReview.pending===0},
 {id:"typecheck",label:"独立目标 Lean 陈述类型检查",current:typed.rows.length,required:targets.size,pass:typed.rows.length===targets.size},
 {id:"proofs",label:"已登记校准证明脚本验证",current:known.rows.length,required:proofs.proofs.length,pass:known.rows.length===proofs.proofs.length},
 {id:"relations",label:"已登记关系脚本验证",current:rel.rows.length,required:scripts.rows.length,pass:rel.rows.length===scripts.rows.length}
];
const report={schema:1,version:"1.0",scope:"开发构建的机械验收；不代表数学语义全面审查、人工验收或上线",gates,allDataGatesPassed:gates.every(g=>g.pass),counts:{rawTargets:targets.size,openCandidates:catalog.targets.filter(x=>x.category==="open-candidate").length,calibrationTargets:catalog.targets.filter(x=>x.category==="known-calibration").length,verifiedEquivalenceGroups:groups.size,openCandidateGroups:researchGroups,exactDistinctStatements:normalized.size,verifiedEquivalences:eq.length},equivalenceClusters:[...groups.values()].filter(ids=>ids.length>1),manualGates:["数学目标学术价值及未发现重复的人工复审","中文界面与译文抽样审校","对标核心流程端到端验收","桌面及移动端视觉与无障碍验收","生产 D1 独立服务、真实证明提交与核验闭环","Cloudflare 正式部署及线上验收"]};
await writeFile(out+"open-math-v1-acceptance.json",JSON.stringify(report,null,2)+"\n");
console.log("RHMATH_V1_ACCEPTANCE "+JSON.stringify({passed:gates.filter(g=>g.pass).length,total:gates.length,blocked:gates.filter(g=>!g.pass).map(g=>g.id),counts:report.counts}));
if(process.argv.includes("--strict")&&!report.allDataGatesPassed)process.exitCode=1;
