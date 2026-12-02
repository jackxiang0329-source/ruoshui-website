import assert from 'node:assert/strict';
import {PrivateNativeHttpError as Http,PrivateNativeTransportError as Transport,
 PrivateNativeAmbiguousSubmitError as Ambiguous,retryPrivateNative,submitPrivateNativeOnce,
 privateNativeRequest} from '../cloudflare-rh/src/latex-native-handoff.js';

const signal=new AbortController().signal,options={delay:async()=>{},timeoutSignal:()=>new AbortController().signal};
const archive=new Uint8Array(30),expected={main:'main.tex',engine:'xelatex'};
let calls=[],delays=[],remembered=0;
const recovered=await submitPrivateNativeOnce(async(action,s,body)=>{
 calls.push(action);
 if(action==='submit'){assert.equal(body,archive);throw new Transport('lost response')}
 if(calls.length<4)throw new Http(404,'not found');
 return {status:'ready'};
},signal,archive,expected,{...options,onUnconfirmed:()=>remembered++,delay:async ms=>delays.push(ms)});
assert.equal(recovered.status,'ready');
assert.deepEqual(calls,['submit','status','status','status']);
assert.deepEqual(delays,[500,1000]);assert.equal(remembered,1);
calls=[];
await assert.rejects(()=>submitPrivateNativeOnce(async action=>{calls.push(action);throw new Http(403,'auth')},signal,archive,expected,options),e=>e.status===403);
assert.deepEqual(calls,['submit']);
calls=[];
await assert.rejects(()=>retryPrivateNative(async action=>{calls.push(action);throw new Http(503,'busy')},'status',signal,options),e=>e.status===503);
assert.equal(calls.length,5);
calls=[];
await assert.rejects(()=>retryPrivateNative(async action=>{calls.push(action);throw new Http(404,'not found')},'status',signal,options),e=>e.status===404);
assert.deepEqual(calls,['status']);
calls=[];
await assert.rejects(()=>retryPrivateNative(async action=>{calls.push(action);throw Error('invalid protocol')},'result',signal,options),/invalid protocol/);
assert.deepEqual(calls,['result']);
assert.equal((await retryPrivateNative(async()=>{throw new Http(404,'missing',true)},'release',signal,options)).status,'already-absent');
await assert.rejects(()=>retryPrivateNative(async()=>{throw new Http(404,'proxy')},'release',signal,options),e=>e.status===404);
await assert.rejects(()=>retryPrivateNative(async()=>{},'submit',signal,options),/非上传/);
const abort=new AbortController();remembered=0;
await assert.rejects(()=>submitPrivateNativeOnce(async()=>{abort.abort(Error('deadline'));throw new Transport('lost')},abort.signal,archive,expected,{...options,onUnconfirmed:()=>remembered++}),/deadline/);
assert.equal(remembered,1);
// Real abortable backoff, rather than a mocked clock.
const abortDelay=new AbortController();
const delayed=retryPrivateNative(async()=>{throw new Transport('offline')},'status',abortDelay.signal,{onRetry:()=>queueMicrotask(()=>abortDelay.abort(Error('stop backoff')))});
await assert.rejects(()=>delayed,/stop backoff/);

const origin='https://latex.test',token='a'.repeat(48),job='b'.repeat(32);
const json=(data,status=200,mime='application/json')=>{
 const text=JSON.stringify(data);
 return new Response(text,{status,headers:{'Content-Type':mime,'Content-Length':String(Buffer.byteLength(text))}});
};
const request=(action,fetcher)=>privateNativeRequest(origin,fetcher,token,job,action,signal,archive,expected);
await assert.rejects(()=>request('release',async()=>json({error:'job not found'},404,'text/html')),e=>e instanceof Http&&!e.jobMissing);
await assert.rejects(()=>request('release',async()=>json({error:'job not found'},404)),e=>e instanceof Http&&e.jobMissing);
await assert.rejects(()=>request('release',async()=>json({status:'wrong'})),/释放/);
await assert.rejects(()=>request('cancel',async()=>json({status:'wrong'},202)),/取消/);
assert.equal((await request('release',async()=>json({status:'released'}))).status,'released');
await assert.rejects(()=>request('submit',async()=>json({status:'accepted',job:'wrong'},202)),e=>e instanceof Ambiguous);
await assert.rejects(()=>request('status',async()=>{throw Error('offline')}),e=>e instanceof Transport);
const binary=n=>new Response(new Uint8Array(n),{headers:{'Content-Type':'application/zip','Content-Length':'30'}});
await assert.rejects(()=>request('result',async()=>binary(10)),e=>e instanceof Transport);
await assert.rejects(()=>request('result',async()=>binary(31)),/超限/);
let tries=0;
assert.equal((await retryPrivateNative(action=>request(action,async()=>binary(++tries===1?10:30)),'result',signal,options)).length,30);
assert.equal(tries,2);
console.log('Private recovery: single submission, bounded retries, abortable backoff, verified release and result integrity passed.');
