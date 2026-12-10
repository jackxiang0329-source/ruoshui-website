// Real loopback HTTP, SQLite and shared boundary or full Worker. Not a Cloudflare emulator.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {routeCatalogBoundary} from '../cloudflare-rh/src/catalog-api.mjs';
const workerMode=process.argv[2]==='--worker';
if(process.argv.length!==2+(workerMode?1:0))throw Error('Expected no arguments or --worker');
const worker=workerMode?(await import('../cloudflare-rh/src/worker.js')).default:null;
let n=0,reads=0,assets=0,limited=false,failDb=false,server,base;
const eq=(a,b)=>{assert.deepEqual(a,b);n++};
const db=new DatabaseSync(':memory:');
const limitCalls=[];
try{
 db.exec(readFileSync(new URL('../cloudflare-rh/catalog-migrations/d1/0001_public_catalog.sql',import.meta.url),'utf8'));
 const seed=db.prepare('INSERT INTO rs_public_catalog VALUES(?,?,?,?,?)');
 for(const [id,subject,published] of [['math-a','math',1],['math-b','math',1],['math-c','math',1],['math-d','math',0],['physics-a','physics',1]])seed.run(id,subject,'合成目录 '+id,published,'2026-12-10T00:00:00Z');
 const binding={prepare(sql){reads++;if(failDb)throw Error('synthetic private diagnostic');return {bind(...args){return {async all(){return {success:true,results:db.prepare(sql).all(...args)}}}}}}};
 const limiter={async limit({key}){limitCalls.push(key);return {success:!limited}}};
 const fetchAsset=request=>{assets++;if(new URL(request.url).pathname!=='/api/public-catalogue')throw Error('Unexpected static fallback');return new Response('fixture fallback',{status:404})};
 const env={RUOSHUI_API_GATE:'1',RUOSHUI_CATALOG_BACKEND:'d1',CATALOG_DB:binding,RUOSHUI_READ_LIMITER:limiter,RUOSHUI_WRITE_LIMITER:limiter};
 // The fixture accepts only loopback traffic. CF-Connecting-IP is synthetic, not trusted proxy evidence.
 server=createServer(async(req,res)=>{
  try{
   if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return}
   const request=new Request(base+req.url,{method:req.method,headers:req.headers});
   const response=worker?await worker.fetch(request,{...env,ASSETS:{fetch:fetchAsset}},{}):(await routeCatalogBoundary(request,env,{timeoutMs:100})??fetchAsset(request));
   const bytes=Buffer.from(await response.arrayBuffer());
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(req.method==='HEAD'?undefined:bytes);
  }catch{res.writeHead(500);res.end('fixture failure')}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port;
 const call=(suffix='',options={})=>fetch(base+'/api/public-catalog'+suffix,{...options,headers:{'CF-Connecting-IP':'192.0.2.1',...options.headers},redirect:'error',signal:AbortSignal.timeout(3000)});
 const check=async(suffix,want,options)=>{const res=await call(suffix,options);eq(res.status,want);eq(res.headers.get('cache-control'),'no-store');eq(res.headers.get('x-content-type-options'),'nosniff');eq(res.headers.get('content-type'),'application/json; charset=utf-8');return res};
 const page=await (await check('?subject=math&limit=2',200)).json();eq(page.items.map(x=>x.id),['math-a','math-b']);eq(page.nextAfter,'math-b');eq(page.items[0].title,'合成目录 math-a');
 const next=await (await check('?subject=math&limit=2&after='+page.nextAfter,200)).json();eq(next.items.map(x=>x.id),['math-c']);eq(next.nextAfter,null);
 eq((await (await check('?subject=physics',200)).json()).items.map(x=>x.id),['physics-a']);
 const item=await (await check('?id=math-a',200)).json();eq(Object.keys(item.item).sort(),['id','publishedAt','subject','title']);
 await check('?id=math-d',404);const before=reads;
 for(const suffix of ['?id=math-a&id=math-b','?id=math-a%27','?subject=math&limit=51','/unknown'])await check(suffix,suffix.startsWith('/')?404:400);
 eq(reads,before);await check('?id=math-a',405,{method:'POST'});eq(limitCalls.at(-1),'write:192.0.2.1');
 await check('?id=math-a',403,{method:'POST',headers:{Origin:'https://other.invalid'}});
 const head=await check('?id=math-a',405,{method:'HEAD'});eq(await head.text(),'');
 await check('?id=math-a',503,{headers:{'CF-Connecting-IP':'','X-Forwarded-For':'192.0.2.1'}});eq(reads,before);
 limited=true;const blocked=await check('?id=math-a',429);eq(blocked.headers.get('retry-after'),'60');eq(reads,before);limited=false;
 failDb=true;const fault=await check('?id=math-a',503);eq(await fault.json(),{error:'Catalog unavailable'});failDb=false;
 await check('?id=math-a',200);eq(reads,before+2);
 env.RUOSHUI_CATALOG_BACKEND='disabled';await check('?id=math-a',404);eq(reads,before+2);env.RUOSHUI_CATALOG_BACKEND='d1';
 const fallback=await fetch(base+'/api/public-catalogue',{headers:{'CF-Connecting-IP':'192.0.2.1'},signal:AbortSignal.timeout(3000)});eq(fallback.status,404);eq(await fallback.text(),'fixture fallback');eq(reads,before+2);eq(assets,1);
 if(worker){
  const health=await fetch(base+'/api/health',{headers:{'CF-Connecting-IP':'192.0.2.1'},signal:AbortSignal.timeout(3000)});eq(health.status,200);eq((await health.json()).ok,true);eq(assets,1);eq(reads,before+2);
 }
 eq(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
}finally{if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}db.close()}
console.log('Catalog loopback HTTP: '+n+' assertions passed (real HTTP, SQLite and '+(workerMode?'full Worker':'shared boundary')+'; simulated cloud bindings)');
