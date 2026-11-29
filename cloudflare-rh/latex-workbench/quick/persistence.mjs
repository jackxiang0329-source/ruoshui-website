const DB_NAME="rhmath-latex-local",STORE="projects",KEY="active";
function openDb(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(new Error("浏览器不支持本地自动保存"));return}
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE)};
    let settled=false;
    request.onsuccess=()=>{const db=request.result;if(settled){db.close();return}settled=true;db.onversionchange=()=>db.close();resolve(db)};
    request.onerror=()=>{if(!settled){settled=true;reject(request.error||new Error("打开本地数据库失败"))}};
    request.onblocked=()=>{if(!settled){settled=true;reject(new Error("本地数据库升级被其他标签页阻塞，请关闭旧标签页后重试"))}};
  });
}
// Read and compare in the same readwrite transaction; never overwrite a newer tab's revision.
export function revisionOf(row){return row==null?null:typeof row.revision==="string"&&row.revision?row.revision:"legacy"}
export function requireRevision(current,expected){
  if(revisionOf(current)!==expected)throw Error("另一标签页已修改本机工程，请先导出 ZIP，再刷新核对。");
}
async function transact(mode,operation){
  const db=await openDb();
  return new Promise((resolve,reject)=>{
    let value,error,tx;
    try{
      tx=db.transaction(STORE,mode);
      const store=tx.objectStore(STORE),request=store.get(KEY);
      request.onsuccess=()=>{try{value=operation(store,request.result)}catch(e){error=e;tx.abort()}};
      request.onerror=()=>{error=request.error};
      tx.oncomplete=()=>{db.close();resolve(value)};
      tx.onabort=()=>{db.close();reject(error||tx.error||new Error("本地存储事务已中止"))};
      tx.onerror=()=>{};
    }catch(e){db.close();reject(e)}
  });
}
export function loadProject(){return transact("readonly",(_store,current)=>current||null)}
export function saveProject(snapshot,expected){
  const revision=crypto.randomUUID();
  return transact("readwrite",(store,current)=>{requireRevision(current,expected);store.put({...snapshot,revision},KEY);return revision});
}
export function clearProject(expected){return transact("readwrite",(store,current)=>{requireRevision(current,expected);store.delete(KEY);return null})}
export function autoPreference(value){return value!=="0"}

// Local change tracking: a successful save only covers its captured edit generation.
export function hasUnsavedChanges(editGeneration,savedGeneration){return editGeneration!==savedGeneration}
