import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const read=async p=>JSON.parse(await readFile(p,"utf8")),sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const d=await read("cloudflare-rh/public/open-math-known-evidence.json"),catalog=await read("cloudflare-rh/public/open-math-local-targets.json"),proofs=await read("cloudflare-rh/lean-runner/KnownTargetProofs.json");
assert.equal(d.schema,1);assert.equal(d.lean,"4.24.0");assert.equal(d.mathlib,"f897ebcf72cd16f89ab4577d0c826cd14afaafc7");assert.match(d.commit,/^[a-f0-9]{40}$/);assert.ok(Number.isSafeInteger(d.runId)&&d.runId>0&&Number.isSafeInteger(d.jobId)&&d.jobId>0);
const targets=new Map(catalog.targets.map(x=>[x.id,x])),p=new Map(proofs.proofs.map(x=>[x.id,x])),seen=new Set();
for(const e of d.rows){const x=targets.get(e.id),q=p.get(e.id);assert.ok(x&&q&&!seen.has(e.id));seen.add(e.id);assert.equal(x.category,"known-calibration");assert.equal(e.leanTypeSha256,sha(x.leanType));assert.equal(e.proofSha256,sha(q.tactics));assert.equal(e.status,"known-calibration-compiled");assert.ok(Array.isArray(e.axioms)&&e.axioms.every(a=>["propext","Classical.choice","Quot.sound"].includes(a)));}
console.log("KNOWN_EVIDENCE_BOUND "+JSON.stringify({verified:d.rows.length,run:d.runId,scope:"historical CI calibration; evidence bound to unchanged exact statement and proof"}));

const relationEvidence=await read("cloudflare-rh/public/open-math-relation-evidence.json"),relationScripts=await read("cloudflare-rh/lean-runner/TargetRelations.json");
assert.equal(relationEvidence.schema,1);assert.equal(relationScripts.schema,1);assert.equal(relationEvidence.lean,d.lean);assert.equal(relationEvidence.mathlib,d.mathlib);assert.match(relationEvidence.commit,/^[a-f0-9]{40}$/);assert.ok(Number.isSafeInteger(relationEvidence.runId)&&relationEvidence.runId>0&&Number.isSafeInteger(relationEvidence.jobId)&&relationEvidence.jobId>0);
const rm=new Map(relationScripts.rows.map(x=>[x.id,x])),rs=new Set();assert.equal(rm.size,relationScripts.rows.length);
for(const e of relationEvidence.rows){const q=rm.get(e.id),l=targets.get(e.left),r=targets.get(e.right);assert.ok(q&&l&&r&&!rs.has(e.id)&&e.left!==e.right);rs.add(e.id);assert.equal(e.left,q.left);assert.equal(e.right,q.right);assert.equal(e.relation,q.relation);assert.ok(["iff","implies"].includes(e.relation));assert.equal(e.leftSha256,sha(l.leanType));assert.equal(e.rightSha256,sha(r.leanType));assert.equal(e.proofSha256,sha(q.tactics));assert.equal(e.status,"relation-compiled");assert.ok(Array.isArray(e.axioms)&&e.axioms.every(x=>["propext","Classical.choice","Quot.sound"].includes(x)));}
console.log("RELATION_EVIDENCE_BOUND "+JSON.stringify({verified:rs.size,equivalences:relationEvidence.rows.filter(x=>x.relation==="iff").length,run:relationEvidence.runId}));

const candidateEvidence=await read("cloudflare-rh/public/open-math-candidate-evidence.json");
assert.equal(candidateEvidence.schema,1);assert.equal(candidateEvidence.lean,d.lean);assert.equal(candidateEvidence.mathlib,d.mathlib);assert.equal(candidateEvidence.commit,d.commit);assert.equal(candidateEvidence.runId,d.runId);assert.equal(candidateEvidence.jobId,d.jobId);
const cm=new Map(candidateEvidence.rows.map(x=>[x.id,x]));assert.equal(cm.size,candidateEvidence.rows.length);assert.ok(cm.size>0&&cm.size<=catalog.targets.length);
for(const [id,e] of cm){const x=targets.get(id);assert.ok(x,"Evidence references unknown target");assert.equal(e.leanTypeSha256,sha(x.leanType));assert.equal(e.status,"candidate-typechecked");}
console.log("CANDIDATE_EVIDENCE_BOUND "+JSON.stringify({typechecked:cm.size,pending:catalog.targets.length-cm.size,run:candidateEvidence.runId}));
