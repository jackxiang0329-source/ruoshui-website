import {ASSET_KEY,parseAssetLibrary,validateAsset} from './gameanything-asset-library.mjs';
export const ASSET_DB_NAME='ruoshui-game-assets-db',ASSET_DB_MAX=48,ASSET_DB_LIMIT=8000000,ASSET_DB_CHANNEL='ruoshui-game-assets-db-change';
export function encodeAssetSnapshot(assets){
 if(!Array.isArray(assets)||assets.length>ASSET_DB_MAX)throw Error('资产库最多48项');
 const raw=JSON.stringify({schema:1,assets:Array.from(assets,validateAsset)});
 return {raw,assets:parseAssetLibrary(raw,ASSET_DB_LIMIT,ASSET_DB_MAX)};
}
export function decodeAssetSnapshot(raw){return parseAssetLibrary(raw,ASSET_DB_LIMIT,ASSET_DB_MAX)}
// Keep the legacy key intact. Only seed an absent DB record, including an empty library.
// All mutations compare the complete previous serialized snapshot in one IDB transaction.
export function openAssetDB(factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{
  if(!factory){reject(Error('浏览器不支持IndexedDB'));return}
  let req,settled=false;
  const fail=e=>{if(!settled){settled=true;reject(e)}};
  try{req=factory.open(ASSET_DB_NAME,1)}catch(e){fail(e);return}
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('library'))db.createObjectStore('library')};
  req.onblocked=()=>fail(Error('资产库升级被其他标签页阻塞，请关闭后重试'));
  req.onerror=()=>fail(req.error??Error('资产库打开失败'));
  req.onsuccess=()=>{const db=req.result;if(settled){db.close();return}settled=true;db.onversionchange=()=>db.close();resolve(db)};
 });
}
export function assetDBTransaction(db,operation,expected,next,legacyRead){
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction('library',operation==='read'?'readonly':'readwrite');
   tx.oncomplete=()=>resolve(output);
   tx.onabort=()=>reject(error??tx.error??Error('资产库事务已回滚'));
   const store=tx.objectStore('library'),req=store.get('snapshot');
   req.onsuccess=()=>{
    try{
     const existing=req.result;
     if(operation==='init'&&existing===undefined){
      const raw=encodeAssetSnapshot(parseAssetLibrary(legacyRead())).raw;
      store.put(raw,'snapshot');output=raw;return;
     }
     if(typeof existing!=='string')throw Error('资产库未初始化或记录损坏');
     decodeAssetSnapshot(existing);
     if(operation==='write'){
      if(existing!==expected)throw Error('资产库已被其他标签页修改，请刷新后重试');
      decodeAssetSnapshot(next);store.put(next,'snapshot');output=next;
     }else output=existing;
    }catch(e){error=e;tx.abort()}
   };
  }catch(e){if(tx){error=e;try{tx.abort()}catch{reject(e)}}else reject(e)}
 });
}
export async function readStoredAssets({factory=globalThis.indexedDB,legacy=()=>globalThis.localStorage.getItem(ASSET_KEY)}={}){
 const db=await openAssetDB(factory);
 try{const raw=await assetDBTransaction(db,'init',null,null,legacy);return {raw,assets:decodeAssetSnapshot(raw)}}finally{db.close()}
}
export async function saveStoredAssets(assets,expected,{factory=globalThis.indexedDB}={}){
 const next=encodeAssetSnapshot(assets),db=await openAssetDB(factory);
 try{await assetDBTransaction(db,'write',expected,next.raw);return next}finally{db.close()}
}
