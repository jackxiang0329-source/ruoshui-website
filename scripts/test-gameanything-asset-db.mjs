import assert from 'node:assert/strict';
import {ASSET_KEY,createAsset,parseAssetLibrary,exportAsset,importAsset} from '../cloudflare-rh/public/gameanything-asset-library.mjs';
import {encodeAssetSnapshot,decodeAssetSnapshot,readStoredAssets,saveStoredAssets,ASSET_DB_MAX,ASSET_DB_LIMIT,exportAssetBackup,importAssetBackup,mergeAssetBackup,ASSET_BACKUP_LIMIT} from '../cloudflare-rh/public/gameanything-asset-db.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=v=>{assert.ok(v);n++},bad=f=>{assert.throws(f);n++},reject=async f=>{await assert.rejects(f);n++};
// Deterministic transaction double: readwrite requests serialized, commit only after success.
// Actual browser IndexedDB integration must be tested separately.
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
const first=createAsset('first','旧版素材','actor',{shirt:'#abcdef'},1),second=createAsset('second','新增素材','texture','abcdef'.repeat(1024),2);
const legacy=JSON.stringify({schema:1,assets:[first]});let reads=0;
const factory=fakeFactory(),opts={factory,legacy:()=>{reads++;return legacy}};
const a=await readStoredAssets(opts);eq(a.assets,[first]);eq(reads,1);eq(factory.raw(),a.raw);
const b=await readStoredAssets(opts);eq(b,a);eq(reads,1);
const c=await saveStoredAssets([first,second],a.raw,opts);eq(c.assets,[first,second]);eq((await readStoredAssets(opts)).assets,[first,second]);
await reject(()=>saveStoredAssets([second],a.raw,opts));eq(factory.raw(),c.raw);
const race=await Promise.allSettled([saveStoredAssets([first],c.raw,opts),saveStoredAssets([second],c.raw,opts)]);
eq(race.map(r=>r.status),['fulfilled','rejected']);eq((await readStoredAssets(opts)).assets,[first]);
const before=factory.raw();factory.setFail(true);await reject(()=>saveStoredAssets([],before,opts));eq(factory.raw(),before);factory.setFail(false);
const empty=await saveStoredAssets([],before,opts);eq(empty.assets,[]);eq((await readStoredAssets(opts)).assets,[]);eq(reads,1);
eq(factory.counts().opened,factory.counts().closed);
const fresh=fakeFactory();await reject(()=>readStoredAssets({factory:fresh,legacy:()=>'{'}));eq(fresh.raw(),undefined);
eq((await readStoredAssets({factory:fresh,legacy:()=>null})).assets,[]);eq((await readStoredAssets({factory:fresh,legacy:()=>legacy})).assets,[]);
await reject(()=>readStoredAssets({factory:null,legacy:()=>legacy}));
const full=Array.from({length:ASSET_DB_MAX},(_,i)=>createAsset('id'+i,'资源'+i,'texture','ffffff'.repeat(1024),i));
eq(encodeAssetSnapshot(full).assets,full);bad(()=>encodeAssetSnapshot([...full,first]));bad(()=>encodeAssetSnapshot([first,first]));bad(()=>decodeAssetSnapshot('x'.repeat(ASSET_DB_LIMIT+1)));bad(()=>parseAssetLibrary(encodeAssetSnapshot(full).raw));
eq(importAsset(exportAsset(second),'copy'),{...second,id:'copy'});
eq(importAssetBackup(exportAssetBackup([first,second])),[first,second]);
eq(mergeAssetBackup([first],[first,second]),[first,second]);eq(mergeAssetBackup([first],[]),[first]);
bad(()=>mergeAssetBackup([first],[{...first,name:'冲突'}]));bad(()=>mergeAssetBackup(full,[first]));
bad(()=>importAssetBackup('{"schema":"wrong","assets":[]}'));bad(()=>importAssetBackup('x'.repeat(ASSET_BACKUP_LIMIT+1)));
bad(()=>importAssetBackup(JSON.stringify({schema:'ruoshui-game-assets-backup/1',assets:[first,first]})));
const restored=await saveStoredAssets(importAssetBackup(exportAssetBackup([first,second])),empty.raw,opts);eq(restored.assets,[first,second]);eq(reads,1);
console.log('GameAnything IndexedDB事务库：'+n+'项断言通过');
