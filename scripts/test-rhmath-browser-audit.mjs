import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditCases,auditResearch,createAuditWorker} from './rhmath-browser-audit.mjs';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
test('entire shipped computation and external manifest catalogs',async()=>{
 const report=await auditResearch(executeResearchWorkerMessage);
 assert.equal(report.status,'passed');assert.equal(report.local.total,90);assert.equal(report.local.passed,90);assert.equal(report.manifests.total,132);assert.equal(report.manifests.passed,132);
});
test('actual worker message roundtrip and failure budget',async()=>{
 const runner=createAuditWorker();try{const cases=auditCases().slice(0,3);const r=await auditResearch(runner.run,{cases});assert.equal(r.local.passed,3);assert.equal(r.status,'passed')}finally{runner.close()}
 const cases=auditCases().slice(0,2);let t=0;
 const r=await auditResearch(()=>({id:-1,ok:true}),{cases,clock:()=>++t});assert.equal(r.local.failed,2);assert.equal(r.status,'failed');
});
