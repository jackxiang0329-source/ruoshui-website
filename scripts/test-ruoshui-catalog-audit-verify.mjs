import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {verifyCatalogAudit as verify} from './catalog-audit-verify.mjs';
import {applyCatalogSqliteRelease as apply} from './catalog-sqlite-writer.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=(fn,code='history-drift')=>{assert.throws(fn,{code});n++};
const item=(id,extra={})=>({source:'ruoshui-physics-bank',revision:'a'.repeat(40),sourceId:id,title:'合成测试',publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved',approvalRef:'test-'+id,...extra});
const m=(...items)=>({schema:1,items}),digest=x=>compareCatalogReleases(x,x).nextDigest;
const a=item('A'),b=item('B'),b2={...b,title:'更新',approvalRef:'test-B2'},b3={...b2,title:'恢复',approvalRef:'test-B3'};
const versions=[m(),m(a,b),m(a,b2),m(a),m(a,b3)];
const args=(v,next=versions[v+1])=>({previous:versions[v],next,expectedVersion:v,expectedDigest:digest(versions[v])});
const open=()=>{const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of ['0001_public_catalog.sql','0002_catalog_audit.sql'])db.exec(readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/'+f,import.meta.url),'utf8'));return db};
const snapshot=db=>['rs_public_catalog','rs_catalog_releases','rs_catalog_events'].map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY 1,2').all());
const withDb=fn=>{const db=open();try{fn(db)}finally{db.close()}};
const fill=db=>{for(let v=0;v<4;v++)apply(db,args(v))};
withDb(db=>{eq(verify(db),{version:0,digest:digest(versions[0]),releases:0,events:0,active:0});for(let v=0;v<4;v++){apply(db,args(v));eq(verify(db),{version:v+1,digest:digest(versions[v+1]),releases:v+2,events:v+2,active:versions[v+1].items.length})}const before=snapshot(db);eq(apply(db,args(4,versions[4])).status,'unchanged');eq(snapshot(db),before)});
// Simulate a privileged corruptor in a disposable database; never disable production protections.
for(const sql of [
 "DROP TRIGGER rs_catalog_events_no_update; UPDATE rs_catalog_events SET next_json=json_set(next_json,'$.title','corrupt') WHERE version=1 AND id='physics-b'",
 "DROP TRIGGER rs_catalog_events_no_update; UPDATE rs_catalog_events SET previous_json=json_set(previous_json,'$.title','corrupt') WHERE version=2",
 "DROP TRIGGER rs_catalog_events_no_delete; DELETE FROM rs_catalog_events WHERE version=2",
 "DROP TRIGGER rs_catalog_events_no_update; UPDATE rs_catalog_events SET kind='restored' WHERE version=2",
 "DROP TRIGGER rs_catalog_events_no_update; UPDATE rs_catalog_events SET next_json=json_set(next_json,'$.source','unknown') WHERE version=1 AND id='physics-b'",
 "DROP TRIGGER rs_catalog_events_no_update; UPDATE rs_catalog_events SET next_json=json_set(next_json,'$.extra','unexpected') WHERE version=1 AND id='physics-b'",
 "PRAGMA foreign_keys=OFF; DROP TRIGGER rs_catalog_releases_no_update; UPDATE rs_catalog_releases SET digest='"+'f'.repeat(64)+"' WHERE version=1; PRAGMA foreign_keys=ON"
])withDb(db=>{fill(db);db.exec(sql);bad(()=>verify(db));const before=snapshot(db);bad(()=>apply(db,args(4,versions[4])));eq(snapshot(db),before)});
withDb(db=>{fill(db);db.exec("UPDATE rs_public_catalog SET title='drift' WHERE id='physics-a'");bad(()=>verify(db));bad(()=>apply(db,args(4,versions[4])),'catalog-drift')});
withDb(db=>{fill(db);db.exec("DROP TRIGGER rs_catalog_events_no_update; CREATE TRIGGER fixture_corrupt AFTER INSERT ON rs_catalog_events WHEN NEW.version=5 BEGIN UPDATE rs_catalog_events SET next_json=json_set(next_json,'$.title','corrupt') WHERE version=1 AND id='physics-b'; END");const before=snapshot(db);bad(()=>apply(db,args(4,m(a,b3,item('C')))));eq(snapshot(db),before);eq(verify(db).version,4)});
console.log('Catalog audit replay: '+n+' assertions passed (real in-memory SQLite)');
