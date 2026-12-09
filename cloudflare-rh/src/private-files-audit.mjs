// Trusted maintenance only, no public route and no writes. Observations are not deletion authority.
const PREFIX='rs-private/v1/',ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function validLimit(limit){if(!Number.isInteger(limit)||limit<1||limit>32)throw Error('Invalid audit limit')}
export async function auditFileRows(db,bucket,{after='',limit=16}={}){
 validLimit(limit);if(after!==''&&!ID.test(after))throw Error('Invalid row cursor');
 const rows=(await db.prepare('SELECT id,bytes,state FROM rs_private_files WHERE id>? ORDER BY id LIMIT ?').bind(after,limit+1).all()).results;
 if(!Array.isArray(rows)||rows.some(r=>!ID.test(r.id)||!['pending','ready','deleting'].includes(r.state)||!Number.isInteger(r.bytes)||r.bytes<1||r.bytes>1048576))throw Error('Invalid file metadata');
 const observations=[];
 for(const r of rows.slice(0,limit)){
  let object;try{object=await bucket.head(PREFIX+r.id)}catch{observations.push({id:r.id,state:r.state,observation:'unavailable'});continue}
  const observation=object===null?'missing':object?.size===r.bytes?'size-match':'size-mismatch';
  observations.push({id:r.id,state:r.state,observation});
 }
 return {observations,nextAfter:rows.length>limit?rows[limit-1].id:null};
}
export async function auditBucketObjects(db,bucket,{cursor,limit=16}={}){
 validLimit(limit);if(cursor!==undefined&&(typeof cursor!=='string'||!cursor||cursor.length>4096))throw Error('Invalid bucket cursor');
 const page=await bucket.list({prefix:PREFIX,limit,...(cursor===undefined?{}:{cursor})});
 if(!Array.isArray(page?.objects)||page.objects.length>limit||typeof page.truncated!=='boolean'||(page.truncated&&(typeof page.cursor!=='string'||!page.cursor||page.cursor.length>4096||page.cursor===cursor)))throw Error('Invalid bucket page');
 const observations=[];let invalidKeys=0;
 for(const object of page.objects){
  const id=typeof object.key==='string'&&object.key.startsWith(PREFIX)?object.key.slice(PREFIX.length):'';
  if(!ID.test(id)){invalidKeys++;continue}
  const r=await db.prepare('SELECT state,bytes FROM rs_private_files WHERE id=?').bind(id).first();
  observations.push({id,observation:!r?'no-row':r.bytes===object.size?'size-match':'size-mismatch',state:r?.state??null});
 }
 return {observations,invalidKeys,nextCursor:page.truncated?page.cursor:null};
}
