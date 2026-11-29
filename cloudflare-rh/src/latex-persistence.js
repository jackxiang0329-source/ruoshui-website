// Entire project stays in IndexedDB. A compare-and-swap revision prevents silent cross-tab overwrites.
import {MAX_MAIN,MAX_FILES,MAX_EXTRAS,safePath,checkPaths} from './latex-project.js';
import {validateHandoff} from '../latex-workbench/quick/project-profile.mjs';
const DB='rhmath-latex-project-v1',STORE='projects',KEY='active';
const enc=new TextEncoder();
export function validateSnapshot(s){
 if(!s||s.schema!==1||!s.settings||!Array.isArray(s.files))throw Error('本机工程格式无效。');
 const v=s.settings;validateHandoff(s.handoff);
 if(typeof v.source!=='string'||enc.encode(v.source).length>MAX_MAIN||typeof v.mainFile!=='string'||safePath(v.mainFile)!==v.mainFile||v.mainFile.includes('/')||!v.mainFile.toLowerCase().endsWith('.tex')||!['tex','markdown'].includes(v.mode)||!['auto','pdflatex','xelatex'].includes(v.engine)||!['paper','book','notes','exercises','minimal'].includes(v.template))throw Error('本机工程主文件或设置无效。');
 if(s.files.length>MAX_FILES)throw Error('本机工程文件数量超限。');
 let size=0;
 for(const f of s.files){if(!f||typeof f.path!=='string'||safePath(f.path)!==f.path||!(f.blob instanceof Blob))throw Error('本机附件无效。');size+=f.blob.size}
 if(size>MAX_EXTRAS)throw Error('本机附件超过 20 MiB。');
 checkPaths([v.mainFile,...s.files.map(f=>f.path)]);
 if(s.edit!==null&&(!s.edit||!s.files.some(f=>f.path===s.edit.path)||typeof s.edit.text!=='string'||enc.encode(s.edit.text).length>MAX_MAIN))throw Error('本机子文件编辑草稿无效。');
 return s;
}
export function checkRevision(actual,expected){
 if((actual?.revision??null)!==expected)throw Error('另一标签页已修改本机工程。请导出当前 ZIP，再恢复或刷新核对，避免覆盖。');
}
function open(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('当前浏览器不支持 IndexedDB。'));return}
  let done=false;
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE)};
  request.onsuccess=()=>{const db=request.result;if(done){db.close();return}done=true;db.onversionchange=()=>db.close();resolve(db)};
  request.onerror=()=>{if(!done){done=true;reject(request.error||Error('无法打开本机数据库。'))}};
  request.onblocked=()=>{if(!done){done=true;reject(Error('本机数据库被其他标签页阻塞。'))}};
 });
}
async function transact(mode,action){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction(STORE,mode);
   const store=tx.objectStore(STORE),request=store.get(KEY);
   request.onsuccess=()=>{try{output=action(store,request.result)}catch(e){error=e;tx.abort()}};
   request.onerror=()=>{error=request.error};
   tx.oncomplete=()=>{db.close();resolve(output)};
   tx.onabort=()=>{db.close();reject(error||tx.error||Error('本机事务已中止。'))};
   tx.onerror=()=>{};
  }catch(e){db.close();reject(e)}
 });
}
export function loadProject(){return transact('readonly',(_store,current)=>current||null)}
export function saveProject(snapshot,expected){
 validateSnapshot(snapshot);
 const revision=crypto.randomUUID();
 return transact('readwrite',(store,current)=>{checkRevision(current,expected);store.put({...snapshot,revision,savedAt:new Date().toISOString()},KEY);return revision});
}
export function deleteProject(expected){return transact('readwrite',(store,current)=>{checkRevision(current,expected);store.delete(KEY);return null})}

const COPY_PREFIX='copy:',MAX_COPIES=12,MAX_COPY_BYTES=64*1024*1024;
export function checkpointName(value){
 const name=String(value).trim().normalize('NFC');
 if(!name||name.length>80||/[\x00-\x1f\x7f]/.test(name))throw Error('工程名称须为 1—80 个有效字符。');
 return name;
}
export function snapshotBytes(s){
 validateSnapshot(s);
 return enc.encode(s.settings.source).length+s.files.reduce((n,f)=>n+f.blob.size,0)+(s.edit?enc.encode(s.edit.text).length:0);
}
export function checkCheckpointBudget(records,bytes){
 if(records.length>=MAX_COPIES||records.reduce((n,r)=>n+r.bytes,0)+bytes>MAX_COPY_BYTES)throw Error('本机工程库已达 12 份或 64 MiB 上限；请导出旧工程并删除不需要的副本。');
}
function copyKey(id){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('无效的本机工程编号。');
 return COPY_PREFIX+id;
}
function copies(mode,fn){
 return open().then(db=>new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction(STORE,mode);const store=tx.objectStore(STORE);
   const req=store.getAll(IDBKeyRange.bound(COPY_PREFIX,COPY_PREFIX+'\uffff'));
   req.onsuccess=()=>{try{output=fn(store,req.result)}catch(e){error=e;tx.abort()}};
   req.onerror=()=>{error=req.error};
   tx.oncomplete=()=>{db.close();resolve(output)};
   tx.onabort=()=>{db.close();reject(error||tx.error||Error('本机工程库事务失败。'))};
  }catch(e){db.close();reject(e)}
 }));
}
export function listCheckpoints(){return copies('readonly',(_store,rows)=>rows.map(({id,name,bytes,createdAt})=>({id,name,bytes,createdAt})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)))}
export function addCheckpoint(name,snapshot){
 name=checkpointName(name);const bytes=snapshotBytes(snapshot),id=crypto.randomUUID(),createdAt=new Date().toISOString();
 return copies('readwrite',(store,rows)=>{checkCheckpointBudget(rows,bytes);store.add({id,name,bytes,createdAt,snapshot},copyKey(id));return id});
}
export function readCheckpoint(id){const key=copyKey(id);return copies('readonly',(_store,rows)=>{const row=rows.find(r=>copyKey(r.id)===key);if(!row)throw Error('工程副本不存在。');return validateSnapshot(row.snapshot)})}
export function removeCheckpoint(id){const key=copyKey(id);return copies('readwrite',(store,rows)=>{if(!rows.some(r=>copyKey(r.id)===key))throw Error('工程副本不存在。');store.delete(key)})}
