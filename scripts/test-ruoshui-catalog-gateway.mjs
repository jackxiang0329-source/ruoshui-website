import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {apiSecurityGate} from '../cloudflare-rh/src/api-security-gate.mjs';
import {catalogApi,isCatalogRoute} from '../cloudflare-rh/src/catalog-api.mjs';
const workerMode=process.argv[2]==='--worker';
const worker=workerMode?(await import('../cloudflare-rh/src/worker.js')).default:null;
let n=0,calls=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const db=new DatabaseSync(':memory:');
try{
 db.exec(readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/0001_public_catalog.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO rs_public_catalog VALUES(?,?,?,?,?)').run('math-a','math','合成测试',1,'2026-12-10T00:00:00Z');
 const binding={prepare(sql){calls++;return {bind(...params){return {async all(){return {success:true,results:db.prepare(sql).all(...params)}}}}}}};
 const limits=[];const limiter=group=>({async limit({key}){limits.push([group,key]);return {success:true}}});
 const env={RUOSHUI_API_GATE:'1',RUOSHUI_CATALOG_BACKEND:'d1',CATALOG_DB:binding,RUOSHUI_READ_LIMITER:limiter('read'),RUOSHUI_WRITE_LIMITER:limiter('write')};
 const path='/api/public-catalog';
 const req=(suffix='?id=math-a',method='GET',headers={})=>new Request('https://fixture.test'+path+suffix,{method,headers:{'CF-Connecting-IP':'192.0.2.1',...headers}});
 // Match the Worker dispatch order: real security gate, then reserved catalog namespace.
 async function dispatch(request,config=env){if(worker)return worker.fetch(request,{...config,ASSETS:{fetch(){throw Error('Catalog unexpectedly fell through to assets')}}},{});const blocked=await apiSecurityGate(request,config,{timeoutMs:25});if(blocked)return blocked;if(isCatalogRoute(new URL(request.url).pathname))return catalogApi(request,config);throw Error('Unexpected non-catalog route')}
 async function status(request,config,want){const before=calls,r=await dispatch(request,config);eq(r.status,want);eq(r.headers.get('Cache-Control'),'no-store');eq(r.headers.get('X-Content-Type-Options'),'nosniff');if(want!==200)eq(calls,before);return r}
 for(const p of [path,path+'/',path+'/unknown'])eq(isCatalogRoute(p),true);
 for(const p of ['/api/public-catalogue','/api/public-catalog-other','/','/api/account'])eq(isCatalogRoute(p),false);
 const ok=await status(req(),env,200);eq((await ok.json()).item.id,'math-a');eq(limits.at(-1),['read','read:192.0.2.1']);eq(calls,1);
 for(const suffix of ['/','/unknown?subject=math'])await status(req(suffix),env,404);
 await status(req('/','POST'),env,404);eq(limits.at(-1),['write','write:192.0.2.1']);
 await status(req(),{...env,RUOSHUI_CATALOG_BACKEND:'disabled'},404);
 await status(req(),{...env,RUOSHUI_API_GATE:'0'},503);
 await status(req(),{...env,DB:binding},503);await status(req(),{...env,ACCOUNT_DB:binding},503);
 const limited=await status(req(),{...env,RUOSHUI_READ_LIMITER:{limit:async()=>({success:false})}},429);eq(limited.headers.get('Retry-After'),'60');
 for(const read of [null,{limit:async()=>({})},{limit:async()=>{throw Error('fixture secret')}},{limit:()=>new Promise(()=>{})}])await status(req(),{...env,RUOSHUI_READ_LIMITER:read},503);
 await status(req('?id=math-a','GET',{'CF-Connecting-IP':'','X-Forwarded-For':'192.0.2.1'}),env,503);
 await status(req('?id=math-a','POST',{Origin:'https://other.test'}),env,403);
 await status(req('?id=math-a','POST'),env,405);await status(req('?id=math-a','HEAD'),env,405);await status(req('?id=math-a','DELETE'),env,405);
 await status(req('/%2funknown'),env,400);await status(req('?id='+ 'a'.repeat(9000)),env,414);
 await status(req('?subject=math&subject=math'),env,400);eq(calls,1);
}finally{db.close()}
console.log('Catalog gateway integration: '+n+' assertions passed (real gateway and SQLite; '+(workerMode?'full Worker entry; ':'composed handler; ')+'simulated bindings)');
