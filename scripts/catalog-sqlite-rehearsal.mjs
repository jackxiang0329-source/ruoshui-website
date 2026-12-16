// Disposable SQLite only: no path, external connection, credentials or production writes.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
import {planCatalogImport} from './catalog-import-plan.mjs';
const schema=readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/0001_public_catalog.sql',import.meta.url),'utf8');
const project=e=>({id:e.id,subject:e.subject,title:e.title,published:1,published_at:e.publishedAt});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function rehearseCatalogRelease(previousManifest,nextManifest,{simulateFailure=false}={}){
 if(typeof simulateFailure!=='boolean')throw Error('Invalid rehearsal options');
 const plan=compareCatalogReleases(previousManifest,nextManifest);
 const previous=planCatalogImport(previousManifest).entries,next=planCatalogImport(nextManifest).entries;
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(schema);db.exec(schema);
  const insert=db.prepare('INSERT INTO rs_public_catalog(id,subject,title,published,published_at) VALUES(?,?,?,?,?)');
  const update=db.prepare('UPDATE rs_public_catalog SET title=?,published_at=? WHERE id=? AND subject=? AND published=1');
  const withdraw=db.prepare('UPDATE rs_public_catalog SET published=0 WHERE id=? AND subject=? AND published=1');
  const rows=()=>db.prepare('SELECT id,subject,title,published,published_at FROM rs_public_catalog ORDER BY id').all().map(r=>({...r}));
  const add=e=>insert.run(e.id,e.subject,e.title,1,e.publishedAt);
  const one=r=>{if(r.changes!==1)throw Error('Unexpected row count')};
  for(const e of previous)one(add(e));
  const baseline=rows();
  const report=(status,reason)=>({schema:1,mode:'memory-rehearsal-only',status,reason,counts:plan.counts,previousDigest:plan.previousDigest,nextDigest:plan.nextDigest,baseline,finalRows:rows()});
  if(plan.emptyReplacement)return report('blocked','empty-replacement');
  if(plan.changes.some(c=>c.approvalRefReused))return report('blocked','reused-approval');
  db.exec('BEGIN IMMEDIATE');
  try{
   for(const e of plan.additions)one(add(e));
   for(const c of plan.changes)one(update.run(c.next.title,c.next.publishedAt,c.id,c.next.subject));
   for(const e of plan.withdrawalCandidates)one(withdraw.run(e.id,e.subject));
   if(simulateFailure)throw Error('Injected rehearsal failure');
   if(!equal(rows().filter(r=>r.published===1),next.map(project)))throw Error('Visible catalog mismatch');
   db.exec('COMMIT');
  }catch{
   db.exec('ROLLBACK');
   if(!equal(rows(),baseline))throw Error('Rehearsal rollback mismatch');
   return report('rolled-back','transaction-failed');
  }
  return report('committed',null);
 }finally{db.close()}
}
