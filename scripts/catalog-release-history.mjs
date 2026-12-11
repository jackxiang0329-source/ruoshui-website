// Offline, disposable multi-release simulation. No file database or remote credentials.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {planCatalogImport} from './catalog-import-plan.mjs';
import {compareCatalogReleases} from './catalog-release-diff.mjs';
const schema=readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/0001_public_catalog.sql',import.meta.url),'utf8');
const project=e=>({id:e.id,subject:e.subject,title:e.title,published:1,published_at:e.publishedAt});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function rehearseCatalogHistory(initial,steps){
 if(!Array.isArray(steps)||steps.length>50)throw Error('Invalid release history');
 const initialEntries=planCatalogImport(initial).entries;
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(schema);
  db.exec(`PRAGMA foreign_keys=ON;
   CREATE TABLE rehearsal_releases(version INTEGER PRIMARY KEY,digest TEXT NOT NULL);
   CREATE TABLE rehearsal_events(version INTEGER NOT NULL REFERENCES rehearsal_releases(version),id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('added','updated','withdrawn','restored')),approval_ref TEXT,previous_json TEXT,next_json TEXT,PRIMARY KEY(version,id),UNIQUE(id,approval_ref));`);
  const add=db.prepare('INSERT INTO rs_public_catalog(id,subject,title,published,published_at) VALUES(?,?,?,1,?)');
  const set=db.prepare('UPDATE rs_public_catalog SET title=?,published_at=?,published=? WHERE id=? AND subject=? AND published=?');
  const release=db.prepare('INSERT INTO rehearsal_releases VALUES(?,?)');
  const event=db.prepare('INSERT INTO rehearsal_events VALUES(?,?,?,?,?,?)');
  const used=db.prepare('SELECT 1 AS found FROM rehearsal_events WHERE id=? AND approval_ref=?');
  const latest=db.prepare("SELECT next_json FROM rehearsal_events WHERE id=? AND next_json IS NOT NULL ORDER BY version DESC LIMIT 1");
  const rows=()=>db.prepare('SELECT id,subject,title,published,published_at FROM rs_public_catalog ORDER BY id').all().map(r=>({...r}));
  const snapshot=()=>({rows:rows(),releases:db.prepare('SELECT * FROM rehearsal_releases ORDER BY version').all().map(r=>({...r})),events:db.prepare('SELECT * FROM rehearsal_events ORDER BY version,id').all().map(r=>({...r}))});
  const one=r=>{if(r.changes!==1)throw Error('Unexpected row count')};
  let current=initial,version=0,digest=compareCatalogReleases(initial,initial).nextDigest;
  one(release.run(version,digest));
  for(const e of initialEntries){one(add.run(e.id,e.subject,e.title,e.publishedAt));one(event.run(version,e.id,'added',e.approvalRef,null,JSON.stringify(e)))}
  const outcomes=[];
  for(const step of steps){
   if(!step||typeof step!=='object'||Array.isArray(step)||!Object.hasOwn(step,'manifest')||typeof step.expectedPreviousDigest!=='string'||!/^[a-f0-9]{64}$/.test(step.expectedPreviousDigest)||(step.simulateFailure!==undefined&&typeof step.simulateFailure!=='boolean'))throw Error('Invalid release step');
   const plan=compareCatalogReleases(current,step.manifest),next=planCatalogImport(step.manifest).entries;
   const outcome=(status,reason)=>outcomes.push({status,reason,version,digest});
   if(step.expectedPreviousDigest!==digest){outcome('blocked','stale-baseline');continue}
   if(plan.emptyReplacement){outcome('blocked','empty-replacement');continue}
   if([...plan.additions,...plan.changes.map(c=>c.next)].some(e=>used.get(e.id,e.approvalRef))){outcome('blocked','historical-approval-reuse');continue}
   if(!plan.requiresReview){outcome('unchanged',null);continue}
   const baseline=snapshot(),v=version+1;
   db.exec('BEGIN IMMEDIATE');
   try{
    one(release.run(v,plan.nextDigest));
    for(const e of plan.additions){
     const old=latest.get(e.id);
     if(old){one(set.run(e.title,e.publishedAt,1,e.id,e.subject,0));one(event.run(v,e.id,'restored',e.approvalRef,old.next_json,JSON.stringify(e)))}
     else{one(add.run(e.id,e.subject,e.title,e.publishedAt));one(event.run(v,e.id,'added',e.approvalRef,null,JSON.stringify(e)))}
    }
    for(const c of plan.changes){const e=c.next;one(set.run(e.title,e.publishedAt,1,e.id,e.subject,1));one(event.run(v,e.id,'updated',e.approvalRef,JSON.stringify(c.previous),JSON.stringify(e)))}
    for(const e of plan.withdrawalCandidates){one(set.run(e.title,e.publishedAt,0,e.id,e.subject,1));one(event.run(v,e.id,'withdrawn',null,JSON.stringify(e),null))}
    if(step.simulateFailure)throw Error('Injected failure after audit writes');
    if(!equal(rows().filter(r=>r.published===1),next.map(project)))throw Error('Visible catalog mismatch');
    db.exec('COMMIT');
   }catch{
    db.exec('ROLLBACK');if(!equal(snapshot(),baseline))throw Error('History rollback mismatch');outcome('rolled-back','transaction-failed');continue;
   }
   current=step.manifest;version=v;digest=plan.nextDigest;outcome('committed',null);
  }
  return {schema:1,mode:'memory-history-only',version,digest,outcomes,...snapshot()};
 }finally{db.close()}
}
