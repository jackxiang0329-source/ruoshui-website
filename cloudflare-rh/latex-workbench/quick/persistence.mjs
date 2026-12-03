const DB_NAME="rhmath-latex-local",STORE="projects",KEY="active";
function openDb(){return openProjectDatabase(DB_NAME,STORE,{unsupported:'浏览器不支持本地自动保存',failed:'打开本地数据库失败',blocked:'本地数据库升级被其他标签页阻塞，请关闭旧标签页后重试'})}
// Read and compare in the same readwrite transaction; never overwrite a newer tab's revision.
export function revisionOf(row){return row==null?null:typeof row.revision==="string"&&row.revision?row.revision:"legacy"}
export function requireRevision(current,expected){
  if(revisionOf(current)!==expected)throw Error("另一标签页已修改本机工程，请先导出 ZIP，再刷新核对。");
}
function transact(mode,operation){return projectTransaction(openDb,STORE,mode,store=>store.get(KEY),operation,'本地存储事务已中止')}
export function loadProject(){return transact("readonly",(_store,current)=>current||null)}
export function saveProject(snapshot,expected){
  const revision=crypto.randomUUID();
  return transact("readwrite",(store,current)=>{requireRevision(current,expected);store.put({...snapshot,revision},KEY);return revision});
}
export function clearProject(expected){return transact("readwrite",(store,current)=>{requireRevision(current,expected);store.delete(KEY);return null})}
export function autoPreference(value){return value!=="0"}

// Local change tracking: a successful save only covers its captured edit generation.
export function hasUnsavedChanges(editGeneration,savedGeneration){return editGeneration!==savedGeneration}

// One transaction boundary shared by the browser workbenches. Database names and
// stored schemas remain separate so existing projects never require migration.
export function openProjectDatabase(name,storeName,{unsupported,failed,blocked}){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error(unsupported));return}
  const request=indexedDB.open(name,1);let settled=false;
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(storeName))db.createObjectStore(storeName)};
  request.onsuccess=()=>{const db=request.result;if(settled){db.close();return}settled=true;db.onversionchange=()=>db.close();resolve(db)};
  request.onerror=()=>{if(!settled){settled=true;reject(request.error||Error(failed))}};
  request.onblocked=()=>{if(!settled){settled=true;reject(Error(blocked))}};
 });
}
export async function projectTransaction(open,storeName,mode,read,action,failure){
 const db=await open();
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction(storeName,mode);
   const store=tx.objectStore(storeName);
   tx.oncomplete=()=>{db.close();resolve(output)};
   tx.onabort=()=>{db.close();reject(error||tx.error||Error(failure))};
   tx.onerror=()=>{};
   const request=read(store);
   request.onsuccess=()=>{try{output=action(store,request.result)}catch(e){error=e;tx.abort()}};
   request.onerror=()=>{error=request.error};
  }catch(e){try{tx?.abort()}catch{}db.close();reject(e)}
 });
}
// A scheduled action can fire only once, and a superseded callback cannot run.
// Optional edit revision guard is used by the advanced workbench.
export function createDeferredAction({eligible,run,generation,delay=5000,setTimer=setTimeout,clearTimer=clearTimeout}){
 let timer=null,epoch=0;
 function cancel(){epoch++;if(timer!==null)clearTimer(timer);timer=null}
 function schedule(){
  cancel();if(!eligible())return false;
  const token=epoch,revision=generation?.();
  timer=setTimer(()=>{
   if(token!==epoch)return;
   timer=null;epoch++;
   if(eligible()&&(!generation||generation()===revision))run();
  },delay);
  return true;
 }
 return {cancel,schedule};
}
