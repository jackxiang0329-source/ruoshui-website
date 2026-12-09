// Trusted-server-only primitives. Never expose bucket keys, signed URLs or inline HTML.
const MAX=1048576,ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ACTIVE="SELECT a.id FROM rs_sessions s JOIN rs_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.created_at<=? AND s.expires_at>? AND a.status='active' AND a.auth_epoch=s.auth_epoch";
const fail=(status,message)=>Object.assign(new Error(message),{status});
const key=id=>'rs-private/v1/'+id;
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
function clock(now){if(!Number.isSafeInteger(now)||now<0)throw fail(400,'Invalid clock');return now}
function checkId(id){if(typeof id!=='string'||!ID.test(id))throw fail(400,'Invalid file id')}
async function auth(db,authorization){
 if(!db||typeof db.prepare!=='function')throw fail(503,'File storage unavailable');
 if(typeof authorization!=='string'||!/^Bearer rs1_[0-9a-f]{64}$/.test(authorization))throw fail(401,'Unauthorized');
 return hash(new TextEncoder().encode(authorization.slice(7)));
}
function args(h,now){clock(now);return [h,now,now]}
function bucketCheck(bucket){if(!bucket||typeof bucket.put!=='function'||typeof bucket.get!=='function'||typeof bucket.delete!=='function')throw fail(503,'Private bucket unavailable')}
async function row(db,h,id,now){return db.prepare("SELECT id,bytes,sha256,created_at FROM rs_private_files WHERE id=? AND state='ready' AND account_id=("+ACTIVE+")").bind(id,...args(h,now)).first()}
function metadata(r){return {id:r.id,bytes:r.bytes,sha256:r.sha256,createdAt:r.created_at}}
export async function listPrivateFiles(db,authorization,now=Date.now()){
 const h=await auth(db,authorization),rows=(await db.prepare("SELECT f.id,f.bytes,f.sha256,f.created_at FROM ("+ACTIVE+") a LEFT JOIN rs_private_files f ON f.account_id=a.id AND f.state='ready' ORDER BY f.id LIMIT 9").bind(...args(h,now)).all()).results;
 if(!Array.isArray(rows))throw fail(503,'File storage unavailable');if(!rows.length)throw fail(401,'Unauthorized');if(rows.length>8)throw fail(503,'File quota inconsistent');return rows.filter(r=>r.id!==null).map(metadata);
}
export async function uploadPrivateFile(db,bucket,authorization,bytes,{confirmed=false,now=Date.now}={}){
 if(confirmed!==true)throw fail(403,'Explicit upload confirmation required');bucketCheck(bucket);
 const h=await auth(db,authorization);if(!(bytes instanceof Uint8Array)||bytes.byteLength<1||bytes.byteLength>MAX)throw fail(413,'Invalid file size');
 const body=new Uint8Array(bytes),digest=await hash(body),id=crypto.randomUUID(),at=clock(now());
 let r;try{r=await db.prepare("INSERT INTO rs_private_files(id,account_id,bytes,sha256,state,created_at) SELECT ?,id,?,?,'pending',? FROM ("+ACTIVE+")").bind(id,body.length,digest,at,...args(h,at)).run()}catch(e){if(String(e.message).includes('private file quota'))throw fail(409,'File quota reached');throw fail(503,'File storage unavailable')}
 if(r.meta?.changes!==1)throw fail(401,'Unauthorized');
 // On an ambiguous R2 failure keep pending metadata and quota for reconciliation.
 try{const stored=await bucket.put(key(id),body,{httpMetadata:{contentType:'application/octet-stream'}});if(!stored||stored.size!==body.length)throw Error('write mismatch')}catch{throw fail(503,'File upload incomplete')}
 r=await db.prepare("UPDATE rs_private_files SET state='ready' WHERE id=? AND state='pending' AND account_id=("+ACTIVE+")").bind(id,...args(h,now())).run();
 if(r.meta?.changes!==1)throw fail(401,'Upload not published');return metadata({id,bytes:body.length,sha256:digest,created_at:at});
}
export async function downloadPrivateFile(db,bucket,authorization,id,{now=Date.now}={}){
 checkId(id);bucketCheck(bucket);const h=await auth(db,authorization),r=await row(db,h,id,now());if(!r)throw fail(404,'File not found');
 let object,reader;try{
  object=await bucket.get(key(id));if(!object||object.size!==r.bytes||!Number.isInteger(r.bytes)||r.bytes<1||r.bytes>MAX||!object.body)throw Error('object mismatch');
  reader=object.body.getReader();const data=new Uint8Array(r.bytes);let offset=0;
  while(true){const {done,value}=await reader.read();if(done)break;if(!(value instanceof Uint8Array)||offset+value.length>data.length)throw Error('object too large');data.set(value,offset);offset+=value.length}
  if(offset!==data.length||await hash(data)!==r.sha256)throw Error('object integrity');
  if(!await row(db,h,id,now()))throw fail(404,'File not found');return {metadata:metadata(r),bytes:data};
 }catch(e){if(reader)try{await reader.cancel()}catch{}else if(object?.body)try{await object.body.cancel()}catch{}throw e.status===404?e:fail(503,'File unavailable or corrupted')}finally{if(reader)try{reader.releaseLock()}catch{}}
}
export async function deletePrivateFile(db,bucket,authorization,id,{now=Date.now}={}){
 checkId(id);bucketCheck(bucket);const h=await auth(db,authorization);
 const r=await db.prepare("UPDATE rs_private_files SET state='deleting' WHERE id=? AND state='ready' AND account_id=("+ACTIVE+")").bind(id,...args(h,now())).run();
 if(r.meta?.changes!==1)throw fail(404,'File not found');
 try{await bucket.delete(key(id));const done=await db.prepare("DELETE FROM rs_private_files WHERE id=? AND state='deleting'").bind(id).run();if(done.meta?.changes!==1)throw Error('metadata mismatch')}catch{throw fail(503,'File deletion incomplete')}
 return true;
}
