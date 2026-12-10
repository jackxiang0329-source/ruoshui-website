export function openSnapshotDB(name,factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{
  if(!factory){reject(Error('浏览器不支持IndexedDB'));return}
  let req,settled=false;
  const fail=e=>{if(!settled){settled=true;reject(e)}};
  try{req=factory.open(name,1)}catch(e){fail(e);return}
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('library'))db.createObjectStore('library')};
  req.onblocked=()=>fail(Error('本机数据库升级被其他标签页阻塞，请关闭后重试'));
  req.onerror=()=>fail(req.error??Error('本机数据库打开失败'));
  req.onsuccess=()=>{const db=req.result;if(settled){db.close();return}settled=true;db.onversionchange=()=>db.close();resolve(db)};
 });
}
export function snapshotTransaction(db,operation,expected,next,legacyRead,codec){
 return new Promise((resolve,reject)=>{
  let tx,output,error;
  try{
   tx=db.transaction('library',operation==='read'?'readonly':'readwrite');
   tx.oncomplete=()=>resolve(output);
   tx.onabort=()=>reject(error??tx.error??Error('本机数据库事务已回滚'));
   const store=tx.objectStore('library'),req=store.get('snapshot');
   req.onsuccess=()=>{
    try{
     const existing=req.result;
     if(operation==='init'&&existing===undefined){
      const raw=codec.migrate(legacyRead());
      store.put(raw,'snapshot');output=raw;return;
     }
     if(typeof existing!=='string')throw Error('本机数据库未初始化或记录损坏');
     codec.decode(existing);
     if(operation==='write'){
      if(existing!==expected)throw Error('本机数据库已被其他标签页修改，请刷新后重试');
      codec.decode(next);store.put(next,'snapshot');output=next;
     }else output=existing;
    }catch(e){error=e;tx.abort()}
   };
  }catch(e){if(tx){error=e;try{tx.abort()}catch{reject(e)}}else reject(e)}
 });
}
