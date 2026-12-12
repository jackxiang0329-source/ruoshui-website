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

export const PROJECT_BACKUP_LIMIT=PROJECT_DB_LIMIT+128;
export function exportProjectBackup(projects){
 const {projects:clean}=encodeProjectSnapshot(projects);
 return JSON.stringify({schema:'ruoshui-game-projects-backup/1',projects:clean});
}
export function importProjectBackup(raw){
 if(typeof raw!=='string'||raw.length>PROJECT_BACKUP_LIMIT)throw Error('工程整库备份容量无效');
 const v=JSON.parse(raw);
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||v.schema!=='ruoshui-game-projects-backup/1'||!Object.hasOwn(v,'projects'))throw Error('工程整库备份格式无效');
 return encodeProjectSnapshot(v.projects).projects;
}
export function mergeProjectBackup(current,incoming){
 const a=encodeProjectSnapshot(current).projects,b=encodeProjectSnapshot(incoming).projects,map=new Map(a.map(v=>[v.id,v]));
 for(const v of b){
  if(map.has(v.id)){
   if(JSON.stringify(map.get(v.id))!==JSON.stringify(v))throw Error('存在同编号不同内容的工程；请单独导入工程包另存，不覆盖旧版本');
  }else map.set(v.id,v);
 }
 return encodeProjectSnapshot([...map.values()]).projects;
}
