import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";

const read=async p=>JSON.parse(await readFile(p,"utf8"));
const sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const allowedAxioms=new Set(["propext","Classical.choice","Quot.sound"]);
function uniqueIndex(rows,label){
  assert.ok(Array.isArray(rows)&&rows.length>0,label+" must be a nonempty array");
  const map=new Map();
  for(const row of rows){
    assert.ok(row&&typeof row.id==="string"&&/^source-local-[a-z0-9-]+$/.test(row.id),label+" invalid id");
    assert.ok(!map.has(row.id),label+" duplicate id: "+row.id);
    map.set(row.id,row);
  }
  return map;
}
function audit(d,catalog,proofs){
  assert.equal(d.schema,1);
  assert.equal(catalog.schema,1);
  assert.equal(proofs.schema,1);
  assert.equal(d.scope,"known-calibration-only; not a proof of any open conjecture or a production verification record");
  assert.equal(d.lean,"4.24.0");
  assert.equal(d.mathlib,"f897ebcf72cd16f89ab4577d0c826cd14afaafc7");
  assert.match(d.commit,/^[a-f0-9]{40}$/);
  assert.ok(Number.isSafeInteger(d.runId)&&d.runId>0&&Number.isSafeInteger(d.jobId)&&d.jobId>0);
  const targets=uniqueIndex(catalog.targets,"target catalog");
  const p=uniqueIndex(proofs.proofs,"proof manifest");
  const evidence=uniqueIndex(d.rows,"evidence manifest");
  assert.equal(evidence.size,p.size,"evidence/proof count mismatch");
  const names=new Set();
  for(const [id,q] of p){
    const x=targets.get(id),e=evidence.get(id);
    assert.ok(x&&e,"missing target/evidence for "+id);
    assert.equal(x.category,"known-calibration",id+" is not a known calibration");
    assert.ok(typeof x.leanType==="string"&&x.leanType.trim(),id+" empty statement");
    assert.ok(typeof q.tactics==="string"&&q.tactics.trim(),id+" empty tactics");
    assert.match(e.name,/^om_known_[0-9]+$/);
    assert.ok(!names.has(e.name),"duplicate Lean theorem name: "+e.name);
    names.add(e.name);
    assert.equal(e.leanTypeSha256,sha(x.leanType),id+" statement hash mismatch");
    assert.equal(e.proofSha256,sha(q.tactics),id+" proof hash mismatch");
    assert.equal(e.status,"known-calibration-compiled");
    assert.ok(Array.isArray(e.axioms)&&e.axioms.every(a=>allowedAxioms.has(a))&&new Set(e.axioms).size===e.axioms.length,id+" invalid axiom list");
  }
  return evidence.size;
}

const d=await read("cloudflare-rh/public/open-math-known-evidence.json");
const catalog=await read("cloudflare-rh/public/open-math-local-targets.json");
const proofs=await read("cloudflare-rh/lean-runner/KnownTargetProofs.json");
const verified=audit(d,catalog,proofs);
// Negative regressions: fail closed on omitted, duplicated, stale or misclassified evidence.
const reject=(mutate,label)=>{
  const args=structuredClone([d,catalog,proofs]);
  mutate(...args);
  assert.throws(()=>audit(...args),undefined,label);
};
reject(e=>{e.rows.pop()},"missing evidence");
reject(e=>{e.rows.push({...e.rows[0]})},"duplicate evidence ID");
reject((e,c)=>{c.targets.push({...c.targets[0]})},"duplicate target ID");
reject((e,c,p)=>{p.proofs.push({...p.proofs[0]})},"duplicate proof ID");
reject(e=>{e.rows[0].leanTypeSha256="0".repeat(64)},"stale statement");
reject((e,c,p)=>{p.proofs[0].tactics+=" "},"changed proof");
reject((e,c)=>{c.targets.find(x=>x.id===e.rows[0].id).category="open"},"open conjecture mislabeled");
reject(e=>{e.rows[0].axioms.push("sorryAx")},"unapproved axiom");
reject(e=>{e.scope="open conjecture proof"},"invalid evidence scope");
if(d.rows.length>1)reject(e=>{e.rows[1].name=e.rows[0].name},"duplicate theorem name");
console.log("KNOWN_EVIDENCE_BOUND "+JSON.stringify({verified,run:d.runId,scope:"historical CI calibration; evidence bound to unchanged exact statement and proof",negativeRegressions:d.rows.length>1?10:9}));

 // 候选类型检查与命题关系只证明指定范围，不提升任何开放猜想的证明状态。
const candidate=await read("cloudflare-rh/public/open-math-candidate-evidence.json");
const relations=await read("cloudflare-rh/public/open-math-relation-evidence.json");
const scripts=await read("cloudflare-rh/lean-runner/TargetRelations.json");
function auditExpanded(c,r,s,known,cat){
  const targets=uniqueIndex(cat.targets,"target catalog");
  for(const e of [c,r]){
    assert.equal(e.schema,1);
    for(const k of ["lean","mathlib","commit","runId","jobId","checkoutCommit"])assert.equal(e[k],known[k],k);
    assert.match(e.checkoutCommit,/^[a-f0-9]{40}$/);
  }
  assert.match(c.scope,/typechecked.*no proof of open conjectures/i);
  assert.equal(r.scope,"Verified relations between exact catalog propositions; not a proof of their premises or a production verification record.");
  const cm=uniqueIndex(c.rows,"candidate evidence");
  assert.equal(cm.size,targets.size,"candidate coverage");
  for(const [id,t] of targets){
    const e=cm.get(id);assert.ok(e,id);assert.equal(e.status,"candidate-typechecked");assert.equal(e.leanTypeSha256,sha(t.leanType));
  }
  assert.equal(s.schema,1);
  const index=(rows,label)=>{assert.ok(Array.isArray(rows)&&rows.length,label);const m=new Map();for(const x of rows){assert.match(x.id,/^[a-z0-9-]+$/);assert.ok(!m.has(x.id),label+" duplicate "+x.id);m.set(x.id,x)}return m};
  const sm=index(s.rows,"relation scripts"),rm=index(r.rows,"relation evidence"),names=new Set();
  assert.equal(sm.size,rm.size,"relation count mismatch");
  for(const [id,q] of sm){
    const e=rm.get(id);assert.ok(e&&targets.has(q.left)&&targets.has(q.right)&&q.left!==q.right,id);
    assert.ok(["iff","implies"].includes(q.relation));for(const k of ["left","right","relation"])assert.equal(e[k],q[k],id+" "+k);
    assert.match(e.name,/^om_relation_[0-9]+$/);assert.ok(!names.has(e.name));names.add(e.name);
    assert.equal(e.leftSha256,sha(targets.get(q.left).leanType));assert.equal(e.rightSha256,sha(targets.get(q.right).leanType));assert.equal(e.proofSha256,sha(q.tactics));
    assert.equal(e.status,"relation-compiled");assert.ok(Array.isArray(e.axioms)&&e.axioms.every(a=>allowedAxioms.has(a))&&new Set(e.axioms).size===e.axioms.length);
  }
  return {typechecked:cm.size,relations:rm.size,equivalences:r.rows.filter(x=>x.relation==="iff").length};
}
const expanded=auditExpanded(candidate,relations,scripts,d,catalog);
const rejectExpanded=(fn,label)=>{const a=structuredClone([candidate,relations,scripts,d,catalog]);fn(...a);assert.throws(()=>auditExpanded(...a),undefined,label)};
rejectExpanded(c=>{c.rows.pop()},"missing candidate");
rejectExpanded(c=>{c.rows[0].status="proved"},"candidate falsely promoted");
rejectExpanded(c=>{c.rows[0].leanTypeSha256="0".repeat(64)},"stale candidate");
rejectExpanded((c,r)=>{r.rows.pop()},"missing relation");
rejectExpanded((c,r)=>{r.rows[0].relation=r.rows[0].relation==="iff"?"implies":"iff"},"changed relation");
rejectExpanded((c,r,s)=>{s.rows[0].tactics+=" "},"changed relation proof");
rejectExpanded((c,r)=>{r.rows[0].axioms.push("sorryAx")},"unapproved relation axiom");
rejectExpanded((c,r)=>{r.runId++},"mismatched CI");
console.log("EXPANDED_EVIDENCE_BOUND "+JSON.stringify({...expanded,run:d.runId,negativeRegressions:8,scope:"historical evidence only; no open-conjecture proofs"}));
