// Real Chromium IndexedDB acceptance of repository modules; no production data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]);
const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>GameAnything fixture</title>');return}
  if(!/^\/gameanything-[a-z0-9-]+\.mjs$/.test(req.url))throw Error('not allowed');
  const data=await readFile(root+req.url);
  res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser,context;
try{
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 context=await browser.newContext({serviceWorkers:'block'});
 const external=[];
 await context.route('**/*',route=>{
  if(route.request().url().startsWith(origin+'/'))return route.continue();
  external.push(route.request().url());return route.abort();
 });
 const a=await context.newPage(),b=await context.newPage();
 await a.goto(origin);await b.goto(origin);
 for(const page of [a,b])await page.evaluate(async()=>{
  window.api={
   ...await import('/gameanything-project-db.mjs'),
   ...await import('/gameanything-projects.mjs'),
   ...await import('/gameanything-asset-db.mjs'),
   ...await import('/gameanything-asset-library.mjs'),
   ...await import('/gameanything-voxel.mjs')
  };
 });
 const seed=await a.evaluate(async()=>{
  const p=api.createProject('first','旧工程','voxel',api.sampleVoxel,1);
  const asset=api.createAsset('first','旧素材','actor',{shirt:'#abcdef'},1);
  const projects=JSON.stringify({schema:1,projects:[p]});
  const assets=JSON.stringify({schema:1,assets:[asset]});
  localStorage.setItem(api.PROJECT_KEY,projects);localStorage.setItem(api.ASSET_KEY,assets);
  return {p,asset,projects,assets,project:await api.readStoredProjects(),assetDB:await api.readStoredAssets()};
 });
 assert.deepEqual(seed.project.projects,[seed.p]);assert.deepEqual(seed.assetDB.assets,[seed.asset]);
 const second=await b.evaluate(async()=>({p:await api.readStoredProjects(),a:await api.readStoredAssets()}));
 assert.deepEqual(second.p,seed.project);assert.deepEqual(second.a,seed.assetDB);
 const race=await Promise.allSettled([a,b].map((page,i)=>page.evaluate(async({expected,i})=>{
  const p=api.createProject('race'+i,'并发工程','voxel',api.sampleVoxel,2);
  return api.saveStoredProjects([p],expected);
 },{expected:seed.project.raw,i})));
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(race.filter(r=>r.status==='rejected').length,1);
 const winner=race.find(r=>r.status==='fulfilled').value;
 assert.deepEqual(await b.evaluate(()=>api.readStoredProjects()),winner);
 await b.reload();await b.evaluate(async()=>{window.api={...await import('/gameanything-project-db.mjs'),...await import('/gameanything-asset-db.mjs'),...await import('/gameanything-projects.mjs'),...await import('/gameanything-asset-library.mjs')}});
 assert.deepEqual(await b.evaluate(()=>api.readStoredProjects()),winner);
 assert.deepEqual(await b.evaluate(()=>api.readStoredAssets()),seed.assetDB);
 const legacy=await b.evaluate(()=>[localStorage.getItem(api.PROJECT_KEY),localStorage.getItem(api.ASSET_KEY)]);
 assert.deepEqual(legacy,[seed.projects,seed.assets]);
 const restored=await a.evaluate(async()=>{
  const old=await api.readStoredAssets();
  const backup=api.exportAssetBackup(old.assets);
  await api.saveStoredAssets([],old.raw);
  const empty=await api.readStoredAssets();
  return api.saveStoredAssets(api.importAssetBackup(backup),empty.raw);
 });
 assert.deepEqual(restored.assets,[seed.asset]);
 assert.deepEqual(await b.evaluate(()=>api.readStoredAssets()),restored);
 assert.deepEqual(await b.evaluate(()=>api.readStoredProjects()),winner);
 // Exercise the new project backup against real browser transactions.
 // Preserve the race winner, add a two-version project, and reject collisions.
 const prepared=await a.evaluate(async()=>{
  const current=await api.readStoredProjects();
  const first=api.createProject('backup-project','整库备份工程','voxel',api.sampleVoxel,3);
  const two=api.appendProject(first,'voxel',{...api.sampleVoxel,title:'历史第二版'},4);
  const merged=api.mergeProjectBackup(current.projects,[two]);
  const saved=await api.saveStoredProjects(merged,current.raw);
  return {saved,two,backup:api.exportProjectBackup(saved.projects)};
 });
 assert.deepEqual(prepared.saved.projects,[...winner.projects,prepared.two]);
 assert.equal(prepared.two.versions.length,2);
 const imported=await b.evaluate(async({backup,expected})=>{
  const old=await api.readStoredProjects();
  if(old.raw!==expected)throw Error('wrong snapshot');
  const incoming=api.importProjectBackup(backup);
  const same=api.mergeProjectBackup(old.projects,incoming);
  let conflict=false;
  try{api.mergeProjectBackup(old.projects,[{...incoming.at(-1),name:'冲突工程'}])}catch{conflict=true}
  return {same,conflict,after:await api.readStoredProjects()};
 },{backup:prepared.backup,expected:prepared.saved.raw});
 assert.deepEqual(imported.same,prepared.saved.projects);
 assert.equal(imported.conflict,true);assert.deepEqual(imported.after,prepared.saved);
 const emptyProjects=await a.evaluate(async()=>{
  const current=await api.readStoredProjects();return api.saveStoredProjects([],current.raw);
 });
 assert.deepEqual(emptyProjects.projects,[]);
 const restoredProjects=await b.evaluate(async({backup,expected})=>api.saveStoredProjects(api.importProjectBackup(backup),expected),{backup:prepared.backup,expected:emptyProjects.raw});
 assert.deepEqual(restoredProjects,prepared.saved);
 await assert.rejects(()=>a.evaluate(async({backup,expected})=>api.saveStoredProjects(api.importProjectBackup(backup),expected),{backup:prepared.backup,expected:emptyProjects.raw}));
 await a.reload();
 const afterReload=await a.evaluate(async()=>({projects:await (await import('/gameanything-project-db.mjs')).readStoredProjects(),assets:await (await import('/gameanything-asset-db.mjs')).readStoredAssets()}));
 assert.deepEqual(afterReload.projects,prepared.saved);assert.deepEqual(afterReload.assets,restored);
 assert.deepEqual(external,[]);
 console.log('PASS: real Chromium IndexedDB legacy migration, two-tab CAS, reload, asset and project whole-library backup restore, version preservation, conflict rejection, DB isolation and no external requests');
}finally{
 try{if(context)await context.close()}finally{try{if(browser)await browser.close()}finally{server.closeAllConnections();await new Promise(r=>server.close(r))}}
}
