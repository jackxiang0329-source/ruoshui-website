import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PRIVATE_CHUNK_LIMIT as C,privateUploadMetadata,privateUploadRequest,sendPrivateChunks,
 PrivateNativeHttpError,PrivateNativeTransportError,probePrivateChunks} from '../cloudflare-rh/src/latex-native-handoff.js';
import {validatePrivateJournal} from '../cloudflare-rh/src/latex-private-journal.js';

const signal=new AbortController().signal,hash=async bytes=>createHash('sha256').update(bytes).digest('hex');
const archive=Uint8Array.from({length:2*C+17},(_,i)=>i%251);
const meta=await privateUploadMetadata(archive);
assert.equal(meta.sha256,await hash(archive));
const origin='https://latex.test',token='t'.repeat(48),job='a'.repeat(32),expected={main:'main.tex',engine:'xelatex'};
const response=(data,status=200)=>{
 const body=JSON.stringify(data);
 return new Response(body,{status,headers:{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body))}});
};
const capability={protocol:1,mode:'private-operator',release:'2026',chunkUpload:1,chunkLimit:C,archiveLimit:22*C};
assert.equal(await probePrivateChunks(origin,async()=>response(capability),signal),true);
assert.equal(await probePrivateChunks(origin,async()=>response({...capability,chunkUpload:0}),signal),false);
assert.equal(await probePrivateChunks(origin,async()=>response({...capability,archiveLimit:100*C}),signal),false);

let received=new Uint8Array(archive.length),offset=0,starts=0,commits=0,launches=0,uploads=[],lost=false,lostCommit=false,progress=[],delays=[];
const state=()=>({status:'uploading',job,offset,size:meta.size,sha256:meta.sha256,chunkLimit:C});
const fetcher=async(url,options)=>{
 const action=url.split('/').at(-1);
 assert.equal(options.headers.Authorization,'Bearer '+token);
 assert.equal(options.headers['X-RHMath-Job'],job);
 assert.equal(options.redirect,'error');
 assert.equal(options.credentials,'omit');
 if(action==='upload-start'){
  starts++;
  assert.equal(options.headers['X-RHMath-Upload-Sha256'],meta.sha256);
  assert.equal(options.headers['X-RHMath-Upload-Size'],String(meta.size));
  return response(state(),201);
 }
 if(action==='upload-status')return response(state());
 if(action==='upload-chunk'){
  const o=Number(options.headers['X-RHMath-Offset']),b=options.body;
  uploads.push(o);
  assert.equal(await hash(b),options.headers['X-RHMath-Chunk-Sha256']);
  if(o===offset){received.set(b,o);offset+=b.length}
  else assert.deepEqual(received.subarray(o,o+b.length),b);
  if(!lost){lost=true;throw Error('chunk acknowledgement lost')}
  return response(state());
 }
 if(action==='upload-commit'){
  commits++;if(!launches)launches++;
  if(!lostCommit){lostCommit=true;throw Error('commit acknowledgement lost')}
  return response({status:'accepted',job},202);
 }
 throw Error('unexpected action '+action);
};
const request=(a,s,p)=>privateUploadRequest(origin,fetcher,token,job,a,s,meta,expected,p);
const opts={hash,delay:async ms=>delays.push(ms),onProgress:(o,z)=>progress.push([o,z])};
await sendPrivateChunks(request,archive,meta,signal,opts);
assert.equal(starts,1);assert.equal(launches,1);assert.equal(commits,2);
assert.deepEqual(uploads,[0,0,C,2*C]);assert.deepEqual(received,archive);
assert.deepEqual(progress.map(x=>x[0]),[0,C,2*C,meta.size]);assert.deepEqual(delays,[500,500]);
offset=C;received.fill(0);received.set(archive.subarray(0,C));uploads=[];progress=[];
await sendPrivateChunks(request,archive,meta,signal,{...opts,resume:true});
assert.equal(starts,1);assert.deepEqual(uploads,[C,2*C]);assert.equal(progress[0][0],C);assert.deepEqual(received,archive);
const wrong=archive.slice();wrong[1]^=1;let calls=0;
await assert.rejects(()=>sendPrivateChunks(async()=>{calls++},wrong,meta,signal,opts),/不完全一致/);
assert.equal(calls,0);
await assert.rejects(()=>sendPrivateChunks(async()=>{calls++;throw new PrivateNativeHttpError(404,'missing')},archive,meta,signal,{...opts,resume:true}),e=>e.status===404);
assert.equal(calls,1);
let badCalls=0;
await assert.rejects(()=>sendPrivateChunks(async a=>{badCalls++;return {offset:a==='upload-start'?0:1}},archive,meta,signal,opts),/偏移/);
assert.equal(badCalls,2);
for(const bad of [{...state(),sha256:'0'.repeat(64)},{...state(),offset:meta.size+1}]){
 await assert.rejects(()=>privateUploadRequest(origin,async()=>response(bad),token,job,'upload-status',signal,meta,expected),/身份/);
}
await assert.rejects(()=>privateUploadRequest(origin,async()=>response({status:'accepted',job:'b'.repeat(32)},202),token,job,'upload-commit',signal,meta,expected),/确认/);
let attempts=0;
await assert.rejects(()=>sendPrivateChunks(async()=>{attempts++;throw new PrivateNativeTransportError('offline')},archive,meta,signal,opts),e=>e instanceof PrivateNativeTransportError);
assert.equal(attempts,5);
const record={schema:1,jobId:job,createdAt:1,releaseOnly:false,expected:{...expected,projectSha256:'a'.repeat(64)},upload:{...meta,bytes:archive,token}};
assert.deepEqual(validatePrivateJournal(record).upload,meta);
assert.throws(()=>validatePrivateJournal({...record,releaseOnly:true}),/分块/);
console.log('Private chunk upload: SHA-256, replay, exact resume, wrong archive rejection and journal privacy passed.');
