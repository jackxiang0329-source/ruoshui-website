import {PROJECT_KEY,parseProjects,validateProject} from './gameanything-projects.mjs';
import {openSnapshotDB,snapshotTransaction} from './gameanything-snapshot-db.mjs';
export const PROJECT_DB_NAME='ruoshui-game-projects-db',PROJECT_DB_CHANNEL='ruoshui-game-projects-db-change',PROJECT_DB_MAX=32,PROJECT_DB_LIMIT=8000000;
export function encodeProjectSnapshot(projects){
 if(!Array.isArray(projects)||projects.length>PROJECT_DB_MAX)throw Error('最多保存32个工程');
 const raw=JSON.stringify({schema:1,projects:Array.from(projects,validateProject)});
 return {raw,projects:parseProjects(raw,PROJECT_DB_LIMIT,PROJECT_DB_MAX)};
}
export function decodeProjectSnapshot(raw){return parseProjects(raw,PROJECT_DB_LIMIT,PROJECT_DB_MAX)}
const codec={migrate:raw=>encodeProjectSnapshot(parseProjects(raw)).raw,decode:decodeProjectSnapshot};
export async function readStoredProjects({factory=globalThis.indexedDB,legacy=()=>globalThis.localStorage.getItem(PROJECT_KEY)}={}){
 const db=await openSnapshotDB(PROJECT_DB_NAME,factory);
 try{const raw=await snapshotTransaction(db,'init',null,null,legacy,codec);return {raw,projects:decodeProjectSnapshot(raw)}}finally{db.close()}
}
export async function saveStoredProjects(projects,expected,{factory=globalThis.indexedDB}={}){
 const next=encodeProjectSnapshot(projects),db=await openSnapshotDB(PROJECT_DB_NAME,factory);
 try{await snapshotTransaction(db,'write',expected,next.raw,null,codec);return next}finally{db.close()}
}
