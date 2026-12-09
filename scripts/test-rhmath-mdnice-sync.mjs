import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,webcrypto} from 'node:crypto';
import {mdniceSync} from '../cloudflare-rh/src/mdnice-sync.mjs';
import {initialLibrary,encodeLibrary,editDocument,activeDocument} from '../cloudflare-rh/public/toolbox/mdnice-library.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const token='rhmath-sync-'+'s'.repeat(43),base='https://rhmath.example/api/mdnice/v1/';
const raw=encodeLibrary(initialLibrary('a','正文',1));
function setup(){
 let object=null,revision=0,writes=0,limited=false;
 const env={MDNICE_SYNC_ENABLED:'1',MDNICE_SYNC_TOKEN_SHA256:createHash('sha256').update(token).digest('hex'),MDNICE_SYNC_LIMIT:{limit:async()=>({success:!limited})},MDNICE_PRIVATE_BUCKET:{
  get:async key=>{assert.equal(key,'private/mdnice/library-v2.json');return object},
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
 assert.equal((await mdniceSync(req('library','PUT',raw),env)).status,428);
 assert.equal((await mdniceSync(req('library','PUT',raw,{'If-None-Match':'*','If-Match':'"v1"'}),env)).status,428);
 const created=await mdniceSync(req('library','PUT',raw,{'If-None-Match':'*'}),env);
 assert.equal(created.status,200);assert.equal(created.headers.get('etag'),'"v1"');
 const read=await mdniceSync(req(),env);assert.equal(read.status,200);assert.equal(read.headers.get('cache-control'),'no-store');assert.equal(await read.text(),raw);
 assert.equal((await mdniceSync(req('library','PUT',raw,{'If-None-Match':'*'}),env)).status,412);
 const library=initialLibrary('a','正文',1),next=encodeLibrary(editDocument(library,{...activeDocument(library),body:'新版'},2));
 assert.equal((await mdniceSync(req('library','PUT',next,{'If-Match':'"wrong"'}),env)).status,412);
 assert.equal(writes(),1);
 assert.equal((await mdniceSync(req('library','PUT',next,{'If-Match':'"v1"'}),env)).status,200);
 assert.equal(await (await mdniceSync(req(),env)).text(),next);assert.equal(writes(),2);
});
test('invalid and oversized backups never write',async()=>{
 const {env,writes}=setup();
 assert.equal((await mdniceSync(req('library','PUT','{}',{'If-None-Match':'*'}),env)).status,400);
 assert.equal((await mdniceSync(req('library','PUT',raw,{'If-None-Match':'*','Content-Type':'text/html'}),env)).status,415);
 assert.equal((await mdniceSync(req('library','PUT','a'.repeat(5*1024*1024+1),{'If-None-Match':'*'}),env)).status,413);
 assert.equal(writes(),0);
});
