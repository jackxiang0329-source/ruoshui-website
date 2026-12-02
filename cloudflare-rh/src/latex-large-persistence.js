// One explicit native ZIP checkpoint per browser origin. No credentials or PDFs.
const DB='rhmath-latex-large-v1',STORE='drafts',KEY='active';
const LIMIT=22*1024*1024;
const revisionPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateLargeDraft(s){
 if(!s||s.schema!==1||!(s.archive instanceof Blob)||s.archive.size<22||s.archive.size>LIMIT||
 typeof s.name!=='string'||!s.name||s.name.length>240||/[\x00-\x1f\x7f/\\]/.test(s.name)||
 typeof s.main!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,230}\.tex$/.test(s.main)||
 !['pdflatex','xelatex','lualatex','latex-dvips'].includes(s.engine)||
 typeof s.projectSha256!=='string'||!/^[a-f0-9]{64}$/.test(s.projectSha256))throw Error('大型工程本机草稿格式无效。');
 return {schema:1,archive:s.archive,name:s.name,main:s.main,engine:s.engine,projectSha256:s.projectSha256};
}
function checkedRecord(s){
 if(!s)return null;
 const draft=validateLargeDraft(s);
 if(typeof s.revision!=='string'||!revisionPattern.test(s.revision)||typeof s.savedAt!=='string'||!Number.isFinite(Date.parse(s.savedAt)))throw Error('大型工程本机草稿版本无效。');
 return {...draft,revision:s.revision,savedAt:s.savedAt};
}
export function checkLargeRevision(current,expected){
 if((current?.revision??null)!==expected)throw Error('本机大型草稿已存在或被其他标签页更新。请先恢复核对，或确认删除旧草稿。');
}
function open(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('当前浏览器不支持 IndexedDB。'));return}
  const request=indexedDB.open(DB,1);let done=false;
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE)};
  request.onsuccess=()=>{const db=request.result;if(done){db.close();return}done=true;db.onversionchange=()=>db.close();resolve(db)};
  request.onerror=()=>{if(!done){done=true;reject(request.error||Error('大型工程本机数据库无法打开。'))}};
  request.onblocked=()=>{if(!done){done=true;reject(Error('大型工程本机数据库被其他标签页阻塞。'))}};
 });
}
async function transact(mode,action){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction(STORE,mode);
   const store=tx.objectStore(STORE),request=store.get(KEY);
   tx.oncomplete=()=>{db.close();resolve(output)};
   tx.onabort=()=>{db.close();reject(error||tx.error||Error('大型工程草稿事务失败。'))};
   request.onsuccess=()=>{try{output=action(store,request.result)}catch(e){error=e;tx.abort()}};
   request.onerror=()=>{error=request.error};
  }catch(e){db.close();reject(e)}
 });
}
export function loadLargeDraft(){return transact('readonly',(_store,current)=>checkedRecord(current))}
export function saveLargeDraft(snapshot,expected){
 const draft=validateLargeDraft(snapshot),revision=crypto.randomUUID(),savedAt=new Date().toISOString();
 return transact('readwrite',(store,current)=>{
  checkLargeRevision(current,expected);
  store.put({...draft,revision,savedAt},KEY);
  return {revision,savedAt};
 });
}
export function deleteLargeDraft(expected){
 return transact('readwrite',(store,current)=>{checkLargeRevision(current,expected);store.delete(KEY);return null});
}

/** Debounced opt-in checkpoint scheduler. Busy/dirty state is checked again
 * at execution; callers re-arm on unlock/apply, never retry a failed write. */
export function createLargeAutosave({eligible,save,delay=5000,setTimer=setTimeout,clearTimer=clearTimeout}){
 let timer=null,generation=0;
 function cancel(){generation++;if(timer!==null){clearTimer(timer);timer=null}}
 function schedule(){
  cancel();
  if(!eligible())return false;
  const current=generation;
  timer=setTimer(()=>{
   if(current!==generation)return;
   timer=null;
   if(eligible())void save();
  },delay);
  return true;
 }
 return {cancel,schedule};
}
