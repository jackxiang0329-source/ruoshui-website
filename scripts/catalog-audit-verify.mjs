// Trusted SQLite maintenance connection. Caller must hold a consistent transaction.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {planCatalogImport} from './catalog-import-plan.mjs';
const fail=()=>Object.assign(Error('Catalog release rejected: history-drift'),{code:'history-drift'});
const hash=entries=>createHash('sha256').update(JSON.stringify(entries),'utf8').digest('hex');
const ordered=map=>[...map.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const row=(e,published)=>({id:e.id,subject:e.subject,title:e.title,published,published_at:e.publishedAt});
function entry(raw){
 const e=JSON.parse(raw);
 const normalized=planCatalogImport({schema:1,items:[{source:e.source,revision:e.revision,sourceId:e.sourceId,title:e.title,publishedAt:e.publishedAt,approvalRef:e.approvalRef,review:'human-approved',rights:'metadata-redistribution-approved'}]}).entries[0];
 if(!same(e,normalized))throw fail();return normalized;
}
export function verifyCatalogAudit(db){
 try{
  // Bound replay work; fail closed rather than silently verify a partial history.
  const releases=db.prepare('SELECT * FROM rs_catalog_releases ORDER BY version LIMIT 1001').all();
  const events=db.prepare('SELECT * FROM rs_catalog_events ORDER BY version,id LIMIT 20001').all();
  const rows=db.prepare('SELECT id,subject,title,published,published_at FROM rs_public_catalog ORDER BY id LIMIT 20001').all().map(r=>({...r}));
  if(releases.length>1000||events.length>20000||rows.length>20000)throw fail();
  const active=new Map(),last=new Map(),approvals=new Set();let index=0,previousDigest=null;
  for(let v=0;v<releases.length;v++){
   const r=releases[v];if(r.version!==v||r.previous_version!==(v===0?null:v-1)||r.previous_digest!==previousDigest)throw fail();
   const start=index;
   while(index<events.length&&events[index].version===v){
    const e=events[index++],old=last.get(e.id),visible=active.has(e.id);
    const before=e.previous_json===null?null:entry(e.previous_json),after=e.next_json===null?null:entry(e.next_json);
    if(v===0||!['added','updated','withdrawn','restored'].includes(e.kind))throw fail();
    if(e.kind==='added'?old!==undefined||before!==null:!old||!same(before,old))throw fail();
    if((e.kind==='updated'||e.kind==='withdrawn')&&!visible||e.kind==='restored'&&visible)throw fail();
    if(e.kind==='withdrawn'){
     if(after!==null||e.approval_ref!==null)throw fail();active.delete(e.id);
    }else{
     if(!after||after.id!==e.id||after.approvalRef!==e.approval_ref||same(old,after))throw fail();
     const key=JSON.stringify([e.id,e.approval_ref]);if(approvals.has(key))throw fail();approvals.add(key);
     active.set(e.id,after);last.set(e.id,after);
    }
   }
   const digest=hash(ordered(active));
   if(r.digest!==digest||v>0&&(index===start||!active.size||digest===previousDigest)||active.size>5000)throw fail();
   previousDigest=digest;
  }
  if(index!==events.length||!same(rows,ordered(last).map(e=>row(e,active.has(e.id)?1:0))))throw fail();
  return {version:releases.length?releases.length-1:0,digest:previousDigest??hash([]),releases:releases.length,events:events.length,active:active.size};
 }catch{throw fail()}
}
