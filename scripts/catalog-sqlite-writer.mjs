// Trusted Node maintenance candidate only. No HTTP route, database opener or remote adapter.
import {isDeepStrictEqual as same} from 'node:util';
import {planCatalogImport} from './catalog-import-plan.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
import {assertCatalogAuditBudget,verifyCatalogAudit} from './catalog-audit-verify.mjs';
const fail=code=>Object.assign(new Error('Catalog release rejected: '+code),{code});
const rowFor=(e,published=1)=>({id:e.id,subject:e.subject,title:e.title,published,published_at:e.publishedAt});
const plain=r=>({...r});
export function applyCatalogSqliteRelease(db,{previous,next,expectedVersion,expectedDigest}={}){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0||expectedVersion>=Number.MAX_SAFE_INTEGER||typeof expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(expectedDigest))throw fail('invalid-baseline');
 const plan=compareCatalogReleases(previous,next),old=planCatalogImport(previous).entries,target=planCatalogImport(next).entries;
 if(plan.previousDigest!==expectedDigest)throw fail('invalid-baseline');
 if(plan.emptyReplacement)throw fail('empty-replacement');
 if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)throw fail('foreign-keys-disabled');
 // Acquire the writer lock before inspecting any database state. Never roll back a transaction we did not open.
 try{db.exec('BEGIN IMMEDIATE')}catch{throw fail('transaction-unavailable')}
 try{
  assertCatalogAuditBudget(db);
  const latest=db.prepare('SELECT version,digest FROM rs_catalog_releases ORDER BY version DESC LIMIT 1').get();
  const rows=()=>db.prepare('SELECT id,subject,title,published,published_at FROM rs_public_catalog ORDER BY id').all().map(plain);
  const events=db.prepare('SELECT e.* FROM rs_catalog_events e JOIN (SELECT id,max(version) AS version FROM rs_catalog_events GROUP BY id) l ON e.id=l.id AND e.version=l.version ORDER BY e.id').all();
  const existing=rows(),history=new Map(events.map(e=>[e.id,e]));
  if(latest?latest.version!==expectedVersion||latest.digest!==expectedDigest:expectedVersion!==0||old.length!==0||existing.length!==0||events.length!==0)throw fail('stale-baseline');
  if(!same(existing.filter(r=>r.published===1),old.map(e=>rowFor(e)))||existing.length!==events.length)throw fail('catalog-drift');
  const oldById=new Map(old.map(e=>[e.id,e]));
  for(const row of existing){
   const e=history.get(row.id),active=oldById.get(row.id);
   if(!e)throw fail('catalog-drift');
   if(active){if(e.kind==='withdrawn'||!same(JSON.parse(e.next_json),active))throw fail('audit-drift')}
   else if(e.kind!=='withdrawn'||!same(row,rowFor(JSON.parse(e.previous_json),0)))throw fail('audit-drift');
  }
  verifyCatalogAudit(db);
  if(!plan.requiresReview){db.exec('COMMIT');return {status:'unchanged',version:expectedVersion,digest:expectedDigest,counts:plan.counts}}
  const used=db.prepare('SELECT 1 FROM rs_catalog_events WHERE id=? AND approval_ref=?');
  if([...plan.additions,...plan.changes.map(c=>c.next)].some(e=>used.get(e.id,e.approvalRef)))throw fail('approval-reuse');
  const one=result=>{if(result.changes!==1)throw fail('row-count')};
  const release=db.prepare('INSERT INTO rs_catalog_releases(version,digest,previous_version,previous_digest) VALUES(?,?,?,?)');
  const event=db.prepare('INSERT INTO rs_catalog_events(version,id,kind,approval_ref,previous_json,next_json) VALUES(?,?,?,?,?,?)');
  const insert=db.prepare('INSERT INTO rs_public_catalog(id,subject,title,published,published_at) VALUES(?,?,?,1,?)');
  const update=db.prepare('UPDATE rs_public_catalog SET title=?,published_at=?,published=? WHERE id=? AND subject=? AND published=?');
  const v=expectedVersion+1;
  if(!latest)one(release.run(0,expectedDigest,null,null));
  one(release.run(v,plan.nextDigest,expectedVersion,expectedDigest));
  for(const e of plan.additions){
   const prior=history.get(e.id);
   if(prior){one(update.run(e.title,e.publishedAt,1,e.id,e.subject,0));one(event.run(v,e.id,'restored',e.approvalRef,prior.previous_json,JSON.stringify(e)))}
   else{one(insert.run(e.id,e.subject,e.title,e.publishedAt));one(event.run(v,e.id,'added',e.approvalRef,null,JSON.stringify(e)))}
  }
  for(const c of plan.changes){const e=c.next;one(update.run(e.title,e.publishedAt,1,e.id,e.subject,1));one(event.run(v,e.id,'updated',e.approvalRef,JSON.stringify(c.previous),JSON.stringify(e)))}
  for(const e of plan.withdrawalCandidates){one(update.run(e.title,e.publishedAt,0,e.id,e.subject,1));one(event.run(v,e.id,'withdrawn',null,JSON.stringify(e),null))}
  if(!same(rows().filter(r=>r.published===1),target.map(e=>rowFor(e))))throw fail('catalog-drift');
  verifyCatalogAudit(db);
  db.exec('COMMIT');return {status:'committed',version:v,digest:plan.nextDigest,counts:plan.counts};
 }catch(error){try{db.exec('ROLLBACK')}catch{throw fail('rollback-failed')}if(typeof error?.code==='string'&&error.message==='Catalog release rejected: '+error.code)throw error;throw fail('transaction-failed')}
}
