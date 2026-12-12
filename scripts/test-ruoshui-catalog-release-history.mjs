import assert from 'node:assert/strict';
import {rehearseCatalogHistory} from './catalog-release-history.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const item=(id,extra={})=>({source:'ruoshui-physics-bank',revision:'a'.repeat(40),sourceId:id,title:'合成测试',publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved',approvalRef:'test-'+id,...extra});
const m=(...items)=>({schema:1,items});
const digest=x=>compareCatalogReleases(x,x).nextDigest;
const step=(old,manifest,simulateFailure=false)=>({manifest,expectedPreviousDigest:digest(old),simulateFailure});
const a=item('A'),b=item('B'),c=item('C'),b2={...b,title:'更新',approvalRef:'test-B2'},b3={...b2,title:'恢复',approvalRef:'test-B3'};
const v0=m(a,b),v1=m(a,b2,c),v2=m(a,c),v3=m(a,b3,c);
const steps=[step(v0,v1),step(v1,v2),step(v2,m(a,b,c)),step(v2,v3,true),step(v2,v3),step(v2,v1),step(v3,v3),step(v3,m()),step(v3,m(a,b,c))];
const r=rehearseCatalogHistory(v0,steps);
eq(r.mode,'memory-history-only');eq(r.version,3);eq(r.digest,digest(v3));
eq(r.outcomes.map(x=>[x.status,x.reason,x.version]),[['committed',null,1],['committed',null,2],['blocked','historical-approval-reuse',2],['rolled-back','transaction-failed',2],['committed',null,3],['blocked','stale-baseline',3],['unchanged',null,3],['blocked','empty-replacement',3],['blocked','historical-approval-reuse',3]]);
eq(r.outcomes[3].digest,digest(v2));eq(r.releases.map(x=>x.version),[0,1,2,3]);eq(r.releases.map(x=>x.digest),[v0,v1,v2,v3].map(digest));
eq(r.events.map(x=>[x.version,x.id,x.kind]),[[0,'physics-a','added'],[0,'physics-b','added'],[1,'physics-b','updated'],[1,'physics-c','added'],[2,'physics-b','withdrawn'],[3,'physics-b','restored']]);
eq(r.events[4].approval_ref,null);eq(r.events[4].next_json,null);eq(JSON.parse(r.events[4].previous_json).approvalRef,b2.approvalRef);eq(JSON.parse(r.events[5].previous_json).approvalRef,b2.approvalRef);eq(JSON.parse(r.events[5].next_json).approvalRef,b3.approvalRef);eq(r.events[5].approval_ref,b3.approvalRef);
eq(r.rows.map(x=>[x.id,x.published]),[['physics-a',1],['physics-b',1],['physics-c',1]]);eq(r.rows[1].title,b3.title);
const withdrawn=rehearseCatalogHistory(v0,steps.slice(0,2));eq(withdrawn.rows[1].published,0);eq(withdrawn.rows[1].title,b2.title);eq(withdrawn.events.length,5);
const rolled=rehearseCatalogHistory(v0,[...steps.slice(0,2),step(v2,v3,true)]);for(const k of ['rows','events','releases','digest','version'])eq(rolled[k],withdrawn[k]);
const empty=rehearseCatalogHistory(m(),[step(m(),m()),step(m(),m(a))]);eq(empty.version,1);eq(empty.events.length,1);eq(empty.outcomes.map(x=>x.status),['unchanged','committed']);
const cross=rehearseCatalogHistory(m(),[step(m(),m(a,{...a,source:'ruoshui-chemistry-bank'}))]);eq(cross.events.length,2);eq(cross.rows.map(x=>x.id),['chemistry-a','physics-a']);
for(const bad of [null,{},Array(51).fill(steps[0])]){assert.throws(()=>rehearseCatalogHistory(v0,bad),/Invalid release history/);n++}
for(const bad of [null,{}, {...steps[0],expectedPreviousDigest:'bad'}, {...steps[0],simulateFailure:'yes'}]){assert.throws(()=>rehearseCatalogHistory(v0,[bad]),/Invalid release step/);n++}
assert.throws(()=>rehearseCatalogHistory(v0,[step(v0,m({...a,review:'machine-reviewed'}))]),/Invalid catalog approval manifest/);n++;
eq(rehearseCatalogHistory(v0,steps),r);
console.log('Catalog release history: '+n+' assertions passed (real in-memory SQLite; synthetic metadata)');
