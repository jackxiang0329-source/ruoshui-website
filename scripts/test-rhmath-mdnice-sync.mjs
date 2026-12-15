import assert from 'node:assert/strict';
import {test} from 'node:test';
import {apiSecurityGate} from '../cloudflare-rh/src/api-security-gate.mjs';
import {createHash,webcrypto} from 'node:crypto';
import {mdniceSync,isBoundedJpeg} from '../cloudflare-rh/src/mdnice-sync.mjs';
import {initialLibrary,encodeLibrary,editDocument,activeDocument} from '../cloudflare-rh/public/toolbox/mdnice-library.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const token='rhmath-sync-'+'s'.repeat(43),base='https://rhmath.example/api/mdnice/v1/';
const raw=encodeLibrary(initialLibrary('a','正文',1));
function setup(){
 let object=null,revision=0,writes=0,limited=false;
 const env={MDNICE_SYNC_ENABLED:'1',MDNICE_SYNC_TOKEN_SHA256:createHash('sha256').update(token).digest('hex'),MDNICE_SYNC_LIMIT:{limit:async()=>({success:!limited})},MDNICE_PRIVATE_BUCKET:{
  get:async key=>{assert.equal(key,'private/mdnice/library-v2.json');return object?{...object,body:new Blob([await object.text()]).stream()}:null},
  put:async(key,body,opts)=>{
   assert.equal(key,'private/mdnice/library-v2.json');assert.equal(opts.httpMetadata.cacheControl,'no-store');
   const cond=opts.onlyIf;
   if(object?cond.get('If-Match')!==object.httpEtag:cond.get('If-None-Match')!=='*')return null;
   object={httpEtag:'"v'+(++revision)+'"',size:Buffer.byteLength(body),text:async()=>body};writes++;return object;
  }
 }};
 return {env,limit:()=>{limited=true},writes:()=>writes};
}
const req=(path='library',method='GET',body,extra={})=>new Request(base+path,{method,headers:{Authorization:'Bearer '+token,...(body!==undefined?{'Content-Type':'application/json'}:{}),...extra},...(body!==undefined?{body}:{})});
test('default disabled, same-origin, strict methods and auth',async()=>{
 const {env,limit}=setup();
 assert.deepEqual(await (await mdniceSync(req('status'),{})).json(),{configured:false,scope:'single-private-workspace'});
 assert.equal((await mdniceSync(req(),{})).status,503);
 assert.equal((await mdniceSync(req('library','GET',undefined,{Origin:'https://evil.example'}),env)).status,403);
 assert.equal((await mdniceSync(req('library?x=1'),env)).status,403);
 assert.equal((await mdniceSync(req('library','DELETE'),env)).status,405);
 assert.equal((await mdniceSync(req('library','GET',undefined,{Authorization:'Bearer wrong'}),env)).status,401);
 assert.equal((await mdniceSync(req(),env)).status,404);limit();
 assert.equal((await mdniceSync(req(),env)).status,429);
});
test('conditional snapshot creation, readback, conflict and successful update',async()=>{
 const {env,writes}=setup();
 assert.equal((await mdniceSync(req('library','POST',raw),env)).status,428);
 assert.equal((await mdniceSync(req('library','POST',raw,{'If-None-Match':'*','If-Match':'"v1"'}),env)).status,428);
 const created=await mdniceSync(req('library','POST',raw,{'If-None-Match':'*'}),env);
 assert.equal(created.status,200);assert.equal(created.headers.get('etag'),'"v1"');
 const read=await mdniceSync(req(),env);assert.equal(read.status,200);assert.equal(read.headers.get('cache-control'),'no-store');assert.equal(await read.text(),raw);
 assert.equal((await mdniceSync(req('library','POST',raw,{'If-None-Match':'*'}),env)).status,412);
 const library=initialLibrary('a','正文',1),next=encodeLibrary(editDocument(library,{...activeDocument(library),body:'新版'},2));
 assert.equal((await mdniceSync(req('library','POST',next,{'If-Match':'"wrong"'}),env)).status,412);
 assert.equal(writes(),1);
 assert.equal((await mdniceSync(req('library','POST',next,{'If-Match':'"v1"'}),env)).status,200);
 assert.equal(await (await mdniceSync(req(),env)).text(),next);assert.equal(writes(),2);
});
test('invalid and oversized backups never write',async()=>{
 const {env,writes}=setup();
 assert.equal((await mdniceSync(req('library','POST','{}',{'If-None-Match':'*'}),env)).status,400);
 assert.equal((await mdniceSync(req('library','POST',raw,{'If-None-Match':'*','Content-Type':'text/html'}),env)).status,415);
 assert.equal((await mdniceSync(req('library','POST','a'.repeat(4*1024*1024+1),{'If-None-Match':'*'}),env)).status,413);
 assert.equal(writes(),0);
});

test('private snapshot readback preserves revision and rejects corrupt or unconfirmed writes',async()=>{
 const good=new TextEncoder().encode(raw);
 const other=new TextEncoder().encode(encodeLibrary(initialLibrary('b','另一个文稿',2)));
 for(const mode of ['correct','missing','other-revision','wrong-content','truncated','oversize','bad-utf8','read-error']){
  const {env}=setup();let writes=0,reads=0,cancelled=0;
  env.MDNICE_PRIVATE_BUCKET={
   put:async(key,body,opts)=>{
    assert.equal(key,'private/mdnice/library-v2.json');assert.equal(body,raw);
    assert.equal(opts.onlyIf.get('If-None-Match'),'*');writes++;return {httpEtag:'"v1"'};
   },
   get:async key=>{
    assert.equal(key,'private/mdnice/library-v2.json');reads++;
    if(mode==='missing')return null;
    if(mode==='read-error')throw Error('fixture read error');
    const bytes=mode==='wrong-content'||mode==='other-revision'?other:mode==='truncated'?good.slice(0,-1):mode==='bad-utf8'?new Uint8Array([255]):good;
    const size=mode==='truncated'?good.length:mode==='oversize'?1:bytes.length;
    return {size,httpEtag:mode==='other-revision'?'"v2"':'"v1"',body:new ReadableStream({start(c){c.enqueue(bytes);if(mode!=='oversize')c.close()},cancel(){cancelled++}})};
   }
  };
  const result=await mdniceSync(req('library','POST',raw,{'If-None-Match':'*'}),env);
  assert.equal(result.status,mode==='correct'?200:mode==='other-revision'?412:mode==='read-error'?503:502,mode);
  assert.equal(result.headers.get('etag'),mode==='correct'?'"v1"':null);
  assert.equal(writes,1);assert.equal(reads,1);
  const fetched=await mdniceSync(req(),env);
  assert.equal(fetched.status,['correct','other-revision','wrong-content'].includes(mode)?200:mode==='missing'?404:mode==='read-error'?503:502,mode);
  assert.equal(fetched.headers.get('cache-control'),'no-store');
  assert.equal(writes,1);assert.equal(reads,2);
  if(mode==='oversize')assert.equal(cancelled,2);
 }
});

test('public JPEG slots are disabled by default, bounded and never overwritten',async()=>{
 const {env}=setup(),objects=new Map();
 env.MDNICE_IMAGES_ENABLED='1';env.MDNICE_IMAGE_LIMIT={limit:async()=>({success:true})};
 env.MDNICE_PUBLIC_IMAGES={
  head:async key=>objects.get(key)||null,
  get:async key=>{const o=objects.get(key);return o?{...o,body:new Blob([o.body]).stream()}:null},
  put:async(key,bytes,opts)=>{
   assert.equal(opts.onlyIf.get('If-None-Match'),'*');if(objects.has(key))return null;
   const object={size:bytes.byteLength,body:bytes,httpMetadata:opts.httpMetadata,customMetadata:opts.customMetadata};objects.set(key,object);return object;
  }
 };
 const jpeg=Uint8Array.from([255,216,255,224,0,2,255,217]);assert.ok(isBoundedJpeg(jpeg));
 const put=(slot,body=jpeg,extra={})=>req('images/'+slot,'POST',body,{'Content-Type':'image/jpeg','If-None-Match':'*',...extra});
 assert.equal((await mdniceSync(req('images/status'),{})).status,200);
 assert.equal((await mdniceSync(put(1),{})).status,503);
 assert.equal((await mdniceSync(put(21),env)).status,404);
 assert.equal((await mdniceSync(put(1,jpeg,{Authorization:'Bearer invalid'}),env)).status,401);
 assert.equal((await mdniceSync(put(1,jpeg,{'If-None-Match':'wrong'}),env)).status,428);
 assert.equal((await mdniceSync(put(1,Uint8Array.from([1,2,3])),env)).status,400);
 assert.equal((await mdniceSync(put(1,new Uint8Array(27001)),env)).status,413);
 const saved=await mdniceSync(put(1),env);assert.equal(saved.status,201);const v=await saved.json();
 assert.equal(v.sha256,createHash('sha256').update(jpeg).digest('hex'));
 assert.equal((await mdniceSync(put(1),env)).status,412);assert.equal(objects.size,1);
 assert.equal((await mdniceSync(req('images/1'),env)).status,200);
 const image=await mdniceSync(new Request(v.url),env);assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/jpeg');
 assert.deepEqual(new Uint8Array(await image.arrayBuffer()),jpeg);
 assert.equal((await mdniceSync(req('images/1/'+'0'.repeat(64)+'.jpg'),env)).status,404);
 assert.equal((await mdniceSync(req('images/1','DELETE'),env)).status,405);
});

test('hash-addressed image GET verifies the actual bounded R2 stream, not metadata alone',async()=>{
 const {env}=setup();
 env.MDNICE_IMAGES_ENABLED='1';env.MDNICE_IMAGE_LIMIT={limit:async()=>({success:true})};
 const jpeg=Uint8Array.from([255,216,255,224,0,2,255,217]);
 const sha=createHash('sha256').update(jpeg).digest('hex');
 const path='images/1/'+sha+'.jpg';
 let meta={size:jpeg.length,httpMetadata:{contentType:'image/jpeg'},customMetadata:{sha256:sha}},chunks=[jpeg],cancelled=0;
 const stream=()=>new ReadableStream({start(controller){for(const chunk of chunks)controller.enqueue(chunk);controller.close()},cancel(){cancelled++}});
 env.MDNICE_PUBLIC_IMAGES={head:async()=>meta,get:async()=>({...meta,body:stream()})};
 const good=await mdniceSync(req(path),env);
 assert.equal(good.status,200);assert.deepEqual(new Uint8Array(await good.arrayBuffer()),jpeg);
 const head=await mdniceSync(req(path,'HEAD'),env);
 assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(jpeg.length));assert.equal(await head.text(),'');
 for(const bad of [Uint8Array.from([255,216,255,224,1,2,255,217]),jpeg.slice(0,-1),new Uint8Array(27001),Uint8Array.from([0,0,0,0,0,0,0,0])]){
  chunks=[bad];
  const result=await mdniceSync(req(path),env);
  assert.equal(result.status,502);assert.equal(result.headers.get('cache-control'),'no-store');
  assert.deepEqual(await result.json(),{error:'invalid_stored_image'});
 }
 chunks=[jpeg.slice(0,3),jpeg.slice(3)];
 assert.equal((await mdniceSync(req(path),env)).status,200);
 for(const size of [NaN,-1,4.5,27001,'8']){
  meta={...meta,size};
  assert.equal((await mdniceSync(req(path),env)).status,404);
 }
 meta={...meta,size:jpeg.length};
 const priorCancelled=cancelled;
 env.MDNICE_PUBLIC_IMAGES.get=async()=>({...meta,body:new ReadableStream({start(c){c.enqueue(new Uint8Array(27001))},cancel(){cancelled++}})});
 assert.equal((await mdniceSync(req(path),env)).status,502);
 assert.equal(cancelled,priorCancelled+1);
});

test('publication requires independent stored bytes and lookup rejects damaged slots',async()=>{
 const jpeg=Uint8Array.from([255,216,255,224,0,2,255,217]);
 const corrupt=Uint8Array.from([255,216,255,224,1,2,255,217]);
 const sha=createHash('sha256').update(jpeg).digest('hex');
 for(const mode of ['correct','corrupt','missing','wrong-metadata','read-error']){
  const {env}=setup();let writes=0,reads=0,stored=false;
  env.MDNICE_IMAGES_ENABLED='1';env.MDNICE_IMAGE_LIMIT={limit:async()=>({success:true})};
  env.MDNICE_PUBLIC_IMAGES={
   put:async(key,bytes,opts)=>{
    assert.equal(key,'published/mdnice/slot-1.jpg');assert.equal(opts.onlyIf.get('If-None-Match'),'*');
    assert.deepEqual(bytes,jpeg);writes++;stored=true;return {};
   },
   get:async key=>{
    assert.equal(key,'published/mdnice/slot-1.jpg');assert.ok(stored);reads++;
    if(mode==='read-error')throw Error('fixture read error');
    if(mode==='missing')return null;
    return {size:jpeg.length,httpMetadata:{contentType:'image/jpeg'},customMetadata:{sha256:mode==='wrong-metadata'?'0'.repeat(64):sha},body:new Blob([mode==='corrupt'?corrupt:jpeg]).stream()};
   }
  };
  const response=await mdniceSync(req('images/1','POST',jpeg,{'Content-Type':'image/jpeg','If-None-Match':'*'}),env);
  assert.equal(response.status,mode==='correct'?201:mode==='read-error'?503:502,mode);
  assert.equal(writes,1);assert.equal(reads,1);
  const published=await response.json();
  if(mode==='correct')assert.equal(published.sha256,sha);
  else{assert.equal(published.url,undefined);assert.equal(response.headers.get('cache-control'),'no-store')}
  const lookup=await mdniceSync(req('images/1'),env);
  assert.equal(lookup.status,mode==='correct'?200:mode==='missing'?404:mode==='read-error'?503:502,mode);
  if(mode!=='correct')assert.equal((await lookup.json()).url,undefined);
  assert.equal(writes,1);assert.equal(reads,2);
 }
});

test('conditional POST works through unchanged outer gate; cross-site and PUT denied',async()=>{
 const {env,writes}=setup();
 const limiter={limit:async()=>({success:true})};
 Object.assign(env,{RUOSHUI_API_GATE:'1',RUOSHUI_READ_LIMITER:limiter,RUOSHUI_WRITE_LIMITER:limiter,RUOSHUI_SENSITIVE_LIMITER:limiter});
 const call=async(method,extra={},body=raw)=>{
  const request=req('library',method,body,{'CF-Connecting-IP':'192.0.2.1','If-None-Match':'*',...extra});
  return await apiSecurityGate(request,env)||await mdniceSync(request,env);
 };
 assert.equal((await call('PUT')).status,405);
 assert.equal((await call('POST',{Origin:'https://other.example'})).status,403);
 assert.equal((await call('POST',{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await call('POST',{'Content-Length':'4194305'})).status,413);
 assert.equal((await call('POST',{'If-None-Match':'wrong'})).status,428);
 assert.equal(writes(),0);
 assert.equal((await call('POST',{Origin:'https://rhmath.example'})).status,200);
 assert.equal((await call('POST')).status,412);
 assert.equal(writes(),1);
});
