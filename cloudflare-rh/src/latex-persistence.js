// Entire project stays in IndexedDB. A compare-and-swap revision prevents silent cross-tab overwrites.
import {MAX_MAIN,MAX_FILES,MAX_EXTRAS,safePath,checkPaths} from './latex-project.js';
const DB='rhmath-latex-project-v1',STORE='projects',KEY='active';
const enc=new TextEncoder();
export function validateSnapshot(s){
 if(!s||s.schema!==1||!s.settings||!Array.isArray(s.files))throw Error('本机工程格式无效。');
 const v=s.settings;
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
