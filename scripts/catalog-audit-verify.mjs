// Trusted SQLite maintenance connection. Caller must hold a consistent transaction.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {planCatalogImport} from './catalog-import-plan.mjs';
const fail=(code='history-drift')=>Object.assign(Error('Catalog release rejected: '+code),{code});
// Hard limits apply before fetching text or materializing history in JavaScript.
export const CATALOG_AUDIT_LIMITS=Object.freeze({releases:1000,events:20000,rows:20000,bytes:16*1024*1024});
const tables=[
 ['rs_catalog_releases',CATALOG_AUDIT_LIMITS.releases,256,['version','digest','previous_version','previous_digest']],
 ['rs_catalog_events',CATALOG_AUDIT_LIMITS.events,20000,['version','id','kind','approval_ref','previous_json','next_json']],
 ['rs_public_catalog',CATALOG_AUDIT_LIMITS.rows,8192,['id','subject','title','published','published_at']]
];
export function assertCatalogAuditBudget(db){
 try{
  let bytes=0;
  for(const [table,limit,maxRow,fields] of tables){
   if(db.prepare('SELECT count(*) AS n FROM (SELECT 1 FROM '+table+' LIMIT ?)').get(limit+1).n>limit)throw fail('history-budget');
   const size=fields.map(k=>'coalesce(length(CAST('+k+' AS BLOB)),0)').join('+');
   const stats=db.prepare('SELECT coalesce(sum(n),0) AS bytes,coalesce(max(n),0) AS largest FROM (SELECT '+size+' AS n FROM '+table+')').get();
   bytes+=stats.bytes;
   if(stats.largest>maxRow||bytes>CATALOG_AUDIT_LIMITS.bytes)throw fail('history-budget');
  }
 }catch(error){if(error?.code==='history-budget'&&error.message==='Catalog release rejected: history-budget')throw error;throw fail()}
}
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
  assertCatalogAuditBudget(db);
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
 }catch(error){if(error?.code==='history-budget'&&error.message==='Catalog release rejected: history-budget')throw error;throw fail()}
}
