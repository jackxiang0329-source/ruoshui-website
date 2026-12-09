import {validateProject,changeProject} from './research-project-core.mjs';
// 事务内读写同一对象仓库，跨标签页拒绝陈旧版本；不退回非原子的 localStorage 写入。
export const DB='rhmath-platform-projects-v1';
export function openProjects(factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{
  if(!factory)return reject(Error('本机项目存储不可用'));
  const req=factory.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id'});
  req.onerror=()=>reject(req.error);
  let blocked=false;
  req.onblocked=()=>{blocked=true;reject(Error('本机项目存储被其他页面阻塞'))};
  req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return}db.onversionchange=()=>db.close();resolve(db)};
 });
}
function transaction(db,mode,action){
 return new Promise((resolve,reject)=>{
  let value,reason;
  const tx=db.transaction('projects',mode),store=tx.objectStore('projects');
  tx.oncomplete=()=>resolve(value);
  tx.onabort=()=>reject(reason||tx.error||Error('项目事务中止'));
  tx.onerror=()=>{};
  const fail=e=>{reason=e;tx.abort()};
  const on=(req,fn)=>{req.onsuccess=()=>{try{fn(req.result)}catch(e){fail(e)}};req.onerror=()=>{reason=req.error}};
  try{action(store,on,v=>{value=v})}catch(e){fail(e)}
 });
}
export function listProjects(db){return transaction(db,'readonly',(s,on,set)=>on(s.getAll(),rows=>set(rows.map(validateProject))))}
// 单项目预检不读取其他项目，也不改变事务内最终版本校验。
export function getProject(db,id){return transaction(db,'readonly',(s,on,set)=>on(s.get(id),p=>set(p===undefined?null:validateProject(p))))}
export function createProject(db,p){
 p=validateProject(p);if(p.revision!==0||p.tasks.some(t=>Object.hasOwn(t,'receipt')))throw Error('新项目必须为版本0且不携带执行摘要');
 return transaction(db,'readwrite',(s,on,set)=>on(s.count(),count=>{
  if(count>=50)throw Error('本机最多50个项目');
  on(s.add(p),()=>set(p));
 }));
}
export function commitProject(db,id,revision,command){
 return transaction(db,'readwrite',(s,on,set)=>on(s.get(id),p=>{
  if(!p)throw Error('项目不存在，请刷新');
  const previousRevision=p.revision,next=changeProject(p,revision,command);
  // Still check the CAS version, but avoid disk writes for validated no-op commands.
  if(next.revision===previousRevision){set(next);return}
  on(s.put(next),()=>set(next));
 }));
}
export function deleteProject(db,id,revision){
 return transaction(db,'readwrite',(s,on,set)=>on(s.get(id),p=>{
  if(!p||validateProject(p).revision!==revision)throw Error('项目已变化，请刷新');
  on(s.delete(id),()=>set(true));
 }));
}
