import {openSnapshotDB,snapshotTransaction} from './gameanything-snapshot-db.mjs';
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
const codec={migrate:raw=>encodeAssetSnapshot(parseAssetLibrary(raw)).raw,decode:decodeAssetSnapshot};
export function openAssetDB(factory=globalThis.indexedDB){return openSnapshotDB(ASSET_DB_NAME,factory)}
export function assetDBTransaction(db,operation,expected,next,legacyRead){return snapshotTransaction(db,operation,expected,next,legacyRead,codec)}
export async function readStoredAssets({factory=globalThis.indexedDB,legacy=()=>globalThis.localStorage.getItem(ASSET_KEY)}={}){
 const db=await openAssetDB(factory);
 try{const raw=await assetDBTransaction(db,'init',null,null,legacy);return {raw,assets:decodeAssetSnapshot(raw)}}finally{db.close()}
}
export async function saveStoredAssets(assets,expected,{factory=globalThis.indexedDB}={}){
 const next=encodeAssetSnapshot(assets),db=await openAssetDB(factory);
 try{await assetDBTransaction(db,'write',expected,next.raw);return next}finally{db.close()}
}

export const ASSET_BACKUP_LIMIT=ASSET_DB_LIMIT+128;
export function exportAssetBackup(assets){
 const {assets:clean}=encodeAssetSnapshot(assets);
 return JSON.stringify({schema:'ruoshui-game-assets-backup/1',assets:clean});
}
export function importAssetBackup(raw){
 if(typeof raw!=='string'||raw.length>ASSET_BACKUP_LIMIT)throw Error('整库备份容量无效');
 const v=JSON.parse(raw);
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||v.schema!=='ruoshui-game-assets-backup/1'||!Object.hasOwn(v,'assets'))throw Error('整库备份格式无效');
 return encodeAssetSnapshot(v.assets).assets;
}
export function mergeAssetBackup(current,incoming){
 const a=encodeAssetSnapshot(current).assets,b=encodeAssetSnapshot(incoming).assets,map=new Map(a.map(v=>[v.id,v]));
 for(const v of b){
  if(map.has(v.id)){if(JSON.stringify(map.get(v.id))!==JSON.stringify(v))throw Error('存在同编号不同内容的资产；请单独导入资产包或确认整库替换');}
  else map.set(v.id,v);
 }
 return encodeAssetSnapshot([...map.values()]).assets;
}
