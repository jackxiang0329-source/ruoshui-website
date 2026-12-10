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
