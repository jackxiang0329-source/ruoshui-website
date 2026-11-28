import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const read=async p=>JSON.parse(await readFile(p,"utf8")),sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const d=await read("cloudflare-rh/public/open-math-known-evidence.json"),catalog=await read("cloudflare-rh/public/open-math-local-targets.json"),proofs=await read("cloudflare-rh/lean-runner/KnownTargetProofs.json");
assert.equal(d.schema,1);assert.equal(d.lean,"4.24.0");assert.equal(d.mathlib,"f897ebcf72cd16f89ab4577d0c826cd14afaafc7");assert.match(d.commit,/^[a-f0-9]{40}$/);assert.ok(Number.isSafeInteger(d.runId)&&d.runId>0&&Number.isSafeInteger(d.jobId)&&d.jobId>0);
const targets=new Map(catalog.targets.map(x=>[x.id,x])),p=new Map(proofs.proofs.map(x=>[x.id,x])),seen=new Set();
for(const e of d.rows){const x=targets.get(e.id),q=p.get(e.id);assert.ok(x&&q&&!seen.has(e.id));seen.add(e.id);assert.equal(x.category,"known-calibration");assert.equal(e.leanTypeSha256,sha(x.leanType));assert.equal(e.proofSha256,sha(q.tactics));assert.equal(e.status,"known-calibration-compiled");assert.ok(Array.isArray(e.axioms)&&e.axioms.every(a=>["propext","Classical.choice","Quot.sound"].includes(a)));}
console.log("KNOWN_EVIDENCE_BOUND "+JSON.stringify({verified:d.rows.length,run:d.runId,scope:"historical CI calibration; evidence bound to unchanged exact statement and proof"}));
