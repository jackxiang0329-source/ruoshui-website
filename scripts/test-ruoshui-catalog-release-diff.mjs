import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const item=(id,extra={})=>({source:'ruoshui-physics-bank',revision:'a'.repeat(40),sourceId:id,title:'合成测试条目',publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved',approvalRef:'synthetic-'+id,...extra});
const manifest=(...items)=>({schema:1,items});
const a=item('A'),b=item('B'),c=item('C'),d=item('D');
const old=manifest(a,b,c),next=manifest(a,{...b,title:'更新后的合成测试标题',revision:'b'.repeat(40)},d);
const plan=compareCatalogReleases(old,next);
eq(plan.mode,'preview-only');eq(plan.baseline,'approval-manifest-not-live-database');eq(plan.counts,{previous:3,next:3,additions:1,changes:1,withdrawalCandidates:1,unchanged:1});
eq(plan.additions.map(x=>x.id),['physics-d']);eq(plan.changes[0].changedFields,['title','revision']);eq(plan.changes[0].approvalRefReused,true);eq(plan.changes[0].previous.title,b.title);eq(plan.withdrawalCandidates.map(x=>x.id),['physics-c']);eq(plan.unchanged,['physics-a']);eq(plan.requiresReview,true);eq(plan.emptyReplacement,false);
eq(compareCatalogReleases(manifest(c,b,a),manifest(d,next.items[1],a)),plan);
const identical=compareCatalogReleases(old,old);eq(identical.previousDigest,identical.nextDigest);eq(identical.requiresReview,false);eq(identical.counts.unchanged,3);eq(/^[a-f0-9]{64}$/.test(plan.previousDigest),true);eq(plan.previousDigest===plan.nextDigest,false);
const empty=compareCatalogReleases(old,manifest());eq(empty.emptyReplacement,true);eq(empty.counts.withdrawalCandidates,3);eq(empty.requiresReview,true);eq(empty.additions,[]);
const first=compareCatalogReleases(manifest(),manifest(a));eq(first.emptyReplacement,false);eq(first.counts.additions,1);eq(first.requiresReview,true);
const renewed=compareCatalogReleases(manifest(a),manifest({...a,approvalRef:'new-approval'}));eq(renewed.changes[0].approvalRefReused,false);eq(renewed.changes[0].changedFields,['approvalRef']);
const caseChange=compareCatalogReleases(manifest(a),manifest({...a,sourceId:'a'}));eq(caseChange.changes[0].changedFields,['sourceId']);eq(caseChange.counts.additions,0);
for(const bad of [manifest({...a,review:'machine-reviewed'}),manifest({...a,rights:'unknown'}),manifest(a,a),{schema:2,items:[]}])for(const pair of [[bad,next],[old,bad]]){assert.throws(()=>compareCatalogReleases(...pair),/Invalid catalog approval manifest/);n++}
const dir=mkdtempSync(join(tmpdir(),'ruoshui-diff-'));try{
 const p=join(dir,'previous.json'),q=join(dir,'next.json');writeFileSync(p,JSON.stringify(old));writeFileSync(q,JSON.stringify(next));
 const cli=fileURLToPath(new URL('./preview-ruoshui-catalog-import.mjs',import.meta.url));const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000});
 const result=run('--compare',p,q);eq(result.status,0);eq(JSON.parse(result.stdout),plan);eq(result.stderr,'');const single=run(p);eq(single.status,0);eq(JSON.parse(single.stdout).count,3);
 const checked=run('--check',p);eq(checked.status,0);eq(checked.stdout.trim(),'Catalog approval manifest valid');eq(checked.stderr,'');eq(checked.stdout.includes(a.approvalRef),false);eq(checked.stdout.includes(a.title),false);
 const invalid=join(dir,'invalid.json');writeFileSync(invalid,JSON.stringify({schema:2,items:[]}));
 for(const args of [['--check'],['--check',p,q],['--check',invalid],['--check',join(dir,'missing')],['--compare'],['--compare',p],['--compare',p,join(dir,'missing')],['--apply',p,q]]){const r=run(...args);eq(r.status,1);eq(r.stdout,'');eq(r.stderr.trim(),'Catalog preview rejected: invalid input or approval manifest')}
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('Catalog release diff: '+n+' assertions passed (synthetic offline manifests)');
