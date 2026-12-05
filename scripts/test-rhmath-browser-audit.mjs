import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXTERNAL_ENGINE_PRESETS} from '../cloudflare-rh/src/latex-research-external.js';
import {RESEARCH_PRESETS} from '../cloudflare-rh/src/latex-research-console.js';
import {auditCases,auditResearch,createAuditWorker} from './rhmath-browser-audit.mjs';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
test('entire shipped computation and external manifest catalogs',async()=>{
 const report=await auditResearch(executeResearchWorkerMessage);
 assert.equal(report.status,'passed');const local=RESEARCH_PRESETS.filter(x=>x.op!=='external_engine_job').map(x=>x.op),external=EXTERNAL_ENGINE_PRESETS.map(x=>x.job.operation);
 assert.ok(local.length>=90);assert.ok(external.length>=142);assert.equal(report.local.total,local.length);assert.equal(report.local.passed,local.length);assert.equal(report.manifests.total,external.length);assert.equal(report.manifests.passed,external.length);assert.deepEqual(report.rows.filter(x=>x.kind==='local-computation').map(x=>x.operation),local);assert.deepEqual(report.rows.filter(x=>x.kind==='external-manifest').map(x=>x.operation),external);
});
test('actual worker message roundtrip and failure budget',async()=>{
 const runner=createAuditWorker();try{const cases=auditCases().slice(0,3);const r=await auditResearch(runner.run,{cases});assert.equal(r.local.passed,3);assert.equal(r.status,'passed')}finally{runner.close()}
 const cases=auditCases().slice(0,2);let t=0;
 const r=await auditResearch(()=>({id:-1,ok:true}),{cases,clock:()=>++t});assert.equal(r.local.failed,2);assert.equal(r.status,'failed');
});
