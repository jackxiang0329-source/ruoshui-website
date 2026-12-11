// HTTP handler + real SQLite, with a D1-compatible read adapter (no Cloudflare service).
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {catalogApi} from '../cloudflare-rh/src/catalog-api.mjs';
import {applyCatalogSqliteRelease as apply} from './catalog-sqlite-writer.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
import {verifyCatalogAudit} from './catalog-audit-verify.mjs';
let n=0,calls=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const item=(source,sourceId,title,approvalRef='ref-'+sourceId)=>({source,sourceId,title,approvalRef,revision:'a'.repeat(40),publishedAt:'2026-12-10T00:00:00Z',review:'human-approved',rights:'metadata-redistribution-approved'});
const math=id=>item('ruoshui-national-olympiads-bank',id,'合成数学 '+id);
const a=math('A'),b=math('B'),c=math('C'),d=math('D'),e=math('E'),p=item('ruoshui-physics-bank','A','合成物理'),h=item('ruoshui-chemistry-bank','A','合成化学');
const m=(...items)=>({schema:1,items}),v0=m(),v1=m(e,c,a,p,h,b,d),v2=m(a,c,d,e,p,h),v3=m(a,{...b,title:'恢复测试',approvalRef:'ref-B2'},c,d,e,p,h);
const release=(db,previous,next,expectedVersion)=>apply(db,{previous,next,expectedVersion,expectedDigest:compareCatalogReleases(previous,previous).nextDigest});
const dir=mkdtempSync(join(tmpdir(),'rs-api-sqlite-'));const path=join(dir,'catalog.sqlite');let writer,reader;
try{
 writer=new DatabaseSync(path);writer.exec('PRAGMA foreign_keys=ON');for(const f of ['0001_public_catalog.sql','0002_catalog_audit.sql'])writer.exec(readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/'+f,import.meta.url),'utf8'));
 reader=new DatabaseSync(path,{readOnly:true});
 const d1={prepare(sql){return {bind(...params){return {async all(){calls++;return {success:true,results:reader.prepare(sql).all(...params)}}}}}}};
 const env={RUOSHUI_API_GATE:'1',RUOSHUI_CATALOG_BACKEND:'d1',CATALOG_DB:d1};
 const query=async(q,config=env,method='GET')=>{const res=await catalogApi(new Request('https://fixture.test/api/public-catalog?'+q,{method}),config);return {status:res.status,body:await res.json(),cache:res.headers.get('cache-control')}};
 const ids=res=>res.body.items.map(x=>x.id);
 eq((await query('subject=math',{})).status,404);eq((await query('subject=math',{...env,RUOSHUI_API_GATE:'0'})).status,503);eq(calls,0);
 eq(await query('subject=math'),{status:200,body:{items:[],nextAfter:null},cache:'no-store'});
 eq(release(writer,v0,v1,0).version,1);
 const first=await query('subject=math&limit=2');eq(first.status,200);eq(ids(first),['math-a','math-b']);eq(first.body.nextAfter,'math-b');eq(first.cache,'no-store');
 const second=await query('subject=math&limit=2&after='+first.body.nextAfter);eq(ids(second),['math-c','math-d']);eq(second.body.nextAfter,'math-d');
 const last=await query('subject=math&limit=2&after='+second.body.nextAfter);eq(ids(last),['math-e']);eq(last.body.nextAfter,null);
 eq(ids(await query('subject=physics')),['physics-a']);eq(ids(await query('subject=chemistry')),['chemistry-a']);
 const exact=await query('id=math-b');eq(exact.body,{item:{id:'math-b',subject:'math',title:b.title,publishedAt:b.publishedAt}});eq(Object.keys(exact.body.item).sort(),['id','publishedAt','subject','title']);
 const before=calls;eq((await query('id=math-a%27')).status,400);eq((await query('subject=math&limit=0')).status,400);eq((await query('id=math-a',env,'POST')).status,405);eq(calls,before);
 assert.throws(()=>reader.exec("UPDATE rs_public_catalog SET title='禁止'"));n++;
 eq(release(writer,v1,v2,1).version,2);eq((await query('id=math-b')).status,404);eq(ids(await query('subject=math&limit=50')),['math-a','math-c','math-d','math-e']);eq(ids(await query('subject=math&after=math-b')),['math-c','math-d','math-e']);eq(writer.prepare("SELECT published FROM rs_public_catalog WHERE id='math-b'").get().published,0);
 eq(release(writer,v2,v3,2).version,3);eq((await query('id=math-b')).body.item.title,'恢复测试');eq(verifyCatalogAudit(writer).version,3);
 // The actual SQLite table allows a malformed date of the right length; API must fail closed.
 writer.prepare('UPDATE rs_public_catalog SET published_at=? WHERE id=?').run('2026-02-30T00:00:00Z','math-b');eq(await query('id=math-b'),{status:503,body:{error:'Catalog unavailable'},cache:'no-store'});eq((await query('subject=math')).status,503);
 writer.prepare('UPDATE rs_public_catalog SET published_at=? WHERE id=?').run(b.publishedAt,'math-b');eq((await query('id=math-b')).status,200);eq(verifyCatalogAudit(writer).version,3);
 eq(writer.prepare('PRAGMA integrity_check').get().integrity_check,'ok');eq(writer.prepare('PRAGMA foreign_key_check').all(),[]);
}finally{reader?.close();writer?.close();rmSync(dir,{recursive:true,force:true})}
console.log('Catalog HTTP SQLite integration: '+n+' assertions passed (real SQLite, simulated D1 binding)');
