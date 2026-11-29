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
async function transact(mode,operation){
  const db=await openDb();
  return new Promise((resolve,reject)=>{
    let value,settled=false;
    const finish=(error)=>{if(settled)return;settled=true;db.close();error?reject(error):resolve(value)};
    let tx;
    try{
      tx=db.transaction(STORE,mode);
      const request=operation(tx.objectStore(STORE));
      request.onsuccess=()=>{value=request.result};
      request.onerror=()=>finish(request.error||new Error("本地存储请求失败"));
    }catch(error){finish(error);return}
    tx.oncomplete=()=>finish(null);
    tx.onabort=()=>finish(tx.error||new Error("本地存储事务已中止"));
    tx.onerror=()=>{};
  });
}
export function loadProject(){return transact("readonly",store=>store.get(KEY))}
export function saveProject(snapshot){return transact("readwrite",store=>store.put(snapshot,KEY))}
export function clearProject(){return transact("readwrite",store=>store.delete(KEY))}
