import assert from 'node:assert/strict';
import {createProject,appendProject,parseProjects,exportProject,importProject} from '../cloudflare-rh/public/gameanything-projects.mjs';
import {encodeProjectSnapshot,decodeProjectSnapshot,readStoredProjects,saveStoredProjects,PROJECT_DB_MAX,PROJECT_DB_LIMIT,PROJECT_DB_NAME,PROJECT_BACKUP_LIMIT,exportProjectBackup,importProjectBackup,mergeProjectBackup} from '../cloudflare-rh/public/gameanything-project-db.mjs';
import {ASSET_DB_NAME} from '../cloudflare-rh/public/gameanything-asset-db.mjs';
import {sampleVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=v=>{assert.ok(v);n++},bad=f=>{assert.throws(f);n++},reject=async f=>{await assert.rejects(f);n++};
function fakeFactory(){
 let raw,tail=Promise.resolve(),fail=false,closed=0,opened=0;
 const db={objectStoreNames:{contains:()=>true},close(){closed++},transaction(name,mode){
  let unlock;const wait=tail;tail=new Promise(r=>{unlock=r});let pending,aborted=false;
  const tx={error:null,abort(){aborted=true;queueMicrotask(()=>{tx.onabort?.();unlock()})},objectStore(){return {
   get(key){const req={};wait.then(()=>{if(aborted)return;req.result=raw;req.onsuccess?.();if(aborted)return;if(fail&&pending!==undefined){tx.error=Error('quota');tx.abort();return}if(pending!==undefined)raw=pending;tx.oncomplete?.();unlock()});return req},
   put(value,key){if(mode!=='readwrite')throw Error('readonly');pending=value}
  }}};
  return tx;
 }};
 return {open(){opened++;const req={result:db};queueMicrotask(()=>req.onsuccess?.());return req},setFail:v=>{fail=v},raw:()=>raw,counts:()=>({opened,closed})};
}

ok(PROJECT_DB_NAME!==ASSET_DB_NAME);
const first=createProject('first','旧工程','voxel',sampleVoxel,1),second=appendProject(first,'voxel',sampleVoxel,2),another=createProject('another','新工程','voxel',sampleVoxel,3);
const legacy=JSON.stringify({schema:1,projects:[second]});let reads=0;
const factory=fakeFactory(),opts={factory,legacy:()=>{reads++;return legacy}};
const a=await readStoredProjects(opts);eq(a.projects,[second]);eq(reads,1);
eq(await readStoredProjects(opts),a);eq(reads,1);
const b=await saveStoredProjects([second,another],a.raw,opts);eq(b.projects,[second,another]);
await reject(()=>saveStoredProjects([first],a.raw,opts));eq(factory.raw(),b.raw);
const race=await Promise.allSettled([saveStoredProjects([first],b.raw,opts),saveStoredProjects([another],b.raw,opts)]);eq(race.map(v=>v.status),['fulfilled','rejected']);eq((await readStoredProjects(opts)).projects,[first]);
const before=factory.raw();factory.setFail(true);await reject(()=>saveStoredProjects([],before,opts));eq(factory.raw(),before);factory.setFail(false);
const empty=await saveStoredProjects([],before,opts);eq(empty.projects,[]);eq((await readStoredProjects(opts)).projects,[]);eq(reads,1);eq(factory.counts().opened,factory.counts().closed);
const fresh=fakeFactory();await reject(()=>readStoredProjects({factory:fresh,legacy:()=>'{'}));eq(fresh.raw(),undefined);
eq((await readStoredProjects({factory:fresh,legacy:()=>null})).projects,[]);eq((await readStoredProjects({factory:fresh,legacy:()=>legacy})).projects,[]);
const full=Array.from({length:PROJECT_DB_MAX},(_,i)=>({...first,id:'p'+i}));eq(encodeProjectSnapshot(full).projects,full);
bad(()=>encodeProjectSnapshot([...full,another]));bad(()=>encodeProjectSnapshot([first,first]));bad(()=>decodeProjectSnapshot('x'.repeat(PROJECT_DB_LIMIT+1)));bad(()=>parseProjects(encodeProjectSnapshot(full).raw));bad(()=>encodeProjectSnapshot([{...first,versions:[{at:1,game:{}}]}]));
eq(importProject(exportProject(second),'copy'),{...second,id:'copy'});
eq(importProjectBackup(exportProjectBackup([second,another])),[second,another]);
eq(mergeProjectBackup([second],[second,another]),[second,another]);
eq(mergeProjectBackup([second],[]),[second]);
bad(()=>mergeProjectBackup([second],[first,another]));
bad(()=>mergeProjectBackup(full,[another]));
bad(()=>importProjectBackup('x'.repeat(PROJECT_BACKUP_LIMIT+1)));
bad(()=>importProjectBackup('{"schema":"wrong","projects":[]}'));
bad(()=>importProjectBackup(JSON.stringify({schema:'ruoshui-game-projects-backup/1',projects:[first,first]})));
const restored=await saveStoredProjects(importProjectBackup(exportProjectBackup([second,another])),empty.raw,opts);
eq(restored.projects,[second,another]);eq((await readStoredProjects(opts)).projects,[second,another]);eq(reads,1);
console.log('GameAnything 独立工程IndexedDB：'+n+'项断言通过');
