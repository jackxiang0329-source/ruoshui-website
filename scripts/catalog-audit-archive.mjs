// Trusted maintenance connections only. No file opener, network, pruning or production route.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {verifyCatalogAudit,CATALOG_AUDIT_LIMITS as limits} from './catalog-audit-verify.mjs';
const maxArchiveBytes=32*1024*1024;
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
const fail=code=>Object.assign(Error('Catalog archive rejected: '+code),{code});
const tables=[
 ['rows','rs_public_catalog',['id','subject','title','published','published_at'],'id',limits.rows],
 ['releases','rs_catalog_releases',['version','digest','previous_version','previous_digest'],'version',limits.releases],
 ['events','rs_catalog_events',['version','id','kind','approval_ref','previous_json','next_json'],'version,id',limits.events]
];
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const bounded=text=>typeof text==='string'&&text.length<=maxArchiveBytes&&text.isWellFormed()&&Buffer.byteLength(text,'utf8')<=maxArchiveBytes;
function transaction(db,write,fn){
 if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)throw fail('foreign-keys-disabled');
 try{db.exec(write?'BEGIN IMMEDIATE':'BEGIN')}catch{throw fail('transaction-unavailable')}
 try{const result=fn();db.exec('COMMIT');return result}catch(error){
  try{db.exec('ROLLBACK')}catch{throw fail('rollback-failed')}
  if(typeof error?.code==='string'&&error.message==='Catalog archive rejected: '+error.code)throw error;
  throw fail('verification-failed');
 }
}
function snapshot(db){
 const checkpoint=verifyCatalogAudit(db);
 const result={schema:1,checkpoint};
 for(const [key,table,fields,order] of tables)result[key]=db.prepare('SELECT '+fields.join(',')+' FROM '+table+' ORDER BY '+order).all().map(r=>({...r}));
 return result;
}
export function exportCatalogArchive(db){
 return transaction(db,false,()=>{
  const text=JSON.stringify(snapshot(db));
  if(!bounded(text))throw fail('archive-budget');
  return Object.freeze({text,sha256:hash(text)});
 });
}
export function restoreCatalogArchive(db,text,expectedSha256){
 if(!bounded(text))throw fail('archive-budget');
 if(!hex(expectedSha256)||hash(text)!==expectedSha256)throw fail('checksum-mismatch');
 let archive;try{archive=JSON.parse(text)}catch{throw fail('invalid-archive')}
 if(!exact(archive,['schema','checkpoint','rows','releases','events'])||archive.schema!==1||JSON.stringify(archive)!==text)throw fail('invalid-archive');
 for(const [key,,fields,,limit] of tables){
  if(!Array.isArray(archive[key])||archive[key].length>limit||archive[key].some(r=>!exact(r,fields)))throw fail('invalid-archive');
 }
 return transaction(db,true,()=>{
  for(const [,table] of tables)if(db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get())throw fail('target-not-empty');
  const statements=Object.fromEntries(tables.map(([key,table,fields])=>[key,db.prepare('INSERT INTO '+table+'('+fields.join(',')+') VALUES('+fields.map(()=>'?').join(',')+')')]));
  const insert=(key,record)=>{
   const fields=tables.find(t=>t[0]===key)[2];
   if(statements[key].run(...fields.map(k=>record[k])).changes!==1)throw fail('verification-failed');
  };
  for(const row of archive.rows)insert('rows',row);
  // Latest-version trigger requires release and its events to be replayed together.
  let i=0;
  for(const release of archive.releases){
   insert('releases',release);
   while(i<archive.events.length&&archive.events[i].version===release.version)insert('events',archive.events[i++]);
  }
  if(i!==archive.events.length)throw fail('verification-failed');
  const actual=snapshot(db);
  if(!same(actual,archive)||JSON.stringify(actual)!==text)throw fail('verification-failed');
  return actual.checkpoint;
 });
}
