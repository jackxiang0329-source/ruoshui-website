// Trusted R2 binding adapter for encrypted catalog archives; no public route or credentials.
const PREFIX='rs-catalog-backup/v1/',MAX=32*1024*1024+52;
const fail=code=>Object.assign(Error('Catalog backup storage rejected: '+code),{code});
const hex=x=>typeof x==='string'&&x.length===64&&/^[a-f0-9]{64}$/.test(x);
const hash=async bytes=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const toHex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const size=n=>Number.isInteger(n)&&n>=53&&n<=MAX;
function envelope(bytes){return bytes instanceof Uint8Array&&size(bytes.length)&&bytes[0]===82&&bytes[1]===83&&bytes[2]===67&&bytes[3]===49&&/^[a-z0-9_-]{16}$/.test(new TextDecoder().decode(bytes.subarray(4,20)))&&new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(32)===bytes.length-52}
function check(bucket,timeout){if(typeof bucket?.put!=='function'||typeof bucket?.get!=='function'||!Number.isInteger(timeout)||timeout<1||timeout>30000)throw fail('invalid-storage')}
function cancel(stream){try{Promise.resolve(stream?.cancel()).catch(()=>{})}catch{}}
function deadline(ms){let timer,expired=false;const end=performance.now()+ms;const pending=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(fail('storage-timeout'))},ms)});const late=()=>expired||performance.now()>=end;return {late,async wait(p){const v=await Promise.race([p,pending]);if(late())throw fail('storage-timeout');return v},close(){clearTimeout(timer)}}}
const known=e=>e?.code==='storage-timeout'&&e.message==='Catalog backup storage rejected: storage-timeout';
async function writeBackup(bucket,encrypted,timeout,verify){
 check(bucket,timeout);if(!envelope(encrypted))throw fail('invalid-envelope');
 const bytes=new Uint8Array(encrypted),d=deadline(timeout);let record,writeStatus;
 try{
  const digest=await d.wait(hash(bytes)),sha256=toHex(digest),key=PREFIX+sha256;
  record={sha256,bytes:bytes.length};
  const result=await d.wait(bucket.put(key,bytes,{onlyIf:new Headers({'If-None-Match':'*'}),sha256:digest.buffer,httpMetadata:{contentType:'application/octet-stream',cacheControl:'no-store'}}));
  if(result===null)writeStatus='already-exists';
  else if(result?.key!==key||result.size!==bytes.length)throw fail('storage-unconfirmed');
  else writeStatus='stored';
 }catch(e){
  if(!verify||!record){if(known(e))throw e;throw fail('storage-unconfirmed')}
  writeStatus='unconfirmed';
 }finally{d.close()}
 if(!verify)return {status:writeStatus,...record};
 // A successful put or conditional conflict is not proof of readable content.
 // A timed-out put may still complete; do not retry, overwrite or delete here.
 const confirmed=await getCatalogBackup(bucket,record,{timeout});
 if(confirmed===null)throw fail('storage-unconfirmed');
 return {status:'verified',writeStatus,...record};
}
export async function putCatalogBackup(bucket,encrypted,{timeout=10000}={}){
 return writeBackup(bucket,encrypted,timeout,false);
}
export async function putVerifiedCatalogBackup(bucket,encrypted,{timeout=10000}={}){
 return writeBackup(bucket,encrypted,timeout,true);
}
export async function getCatalogBackup(bucket,record,{timeout=10000}={}){
 check(bucket,timeout);if(!hex(record?.sha256)||!size(record?.bytes))throw fail('invalid-record');
 const {sha256,bytes}=record,key=PREFIX+sha256,d=deadline(timeout);let object,reader;
 try{
  object=await d.wait(Promise.resolve().then(()=>bucket.get(key)).then(x=>{if(d.late())cancel(x?.body);return x}));
  if(object===null)return null;
  if(object?.key!==key||object.size!==bytes||!object.body)throw fail('storage-corrupt');
  reader=object.body.getReader();const data=new Uint8Array(bytes);let offset=0;
  while(true){const {done,value}=await d.wait(reader.read());if(done)break;if(!(value instanceof Uint8Array)||!value.length||offset+value.length>bytes)throw fail('storage-corrupt');data.set(value,offset);offset+=value.length}
  if(offset!==bytes||!envelope(data)||toHex(await d.wait(hash(data)))!==sha256)throw fail('storage-corrupt');
  return data;
 }catch(e){cancel(reader??object?.body);if(known(e))throw e;throw fail('storage-corrupt')}finally{d.close();try{reader?.releaseLock()}catch{}}
}
