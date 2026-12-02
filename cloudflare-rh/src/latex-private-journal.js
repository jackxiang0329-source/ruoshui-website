// 本机任务日志只保存恢复所需元数据，不含令牌、源码、PDF 或日志。
export const PRIVATE_JOURNAL_KEY='rhmath-private-task-v1';
export const PRIVATE_JOURNAL_LOCK='rhmath-private-task-v1';
export const PRIVATE_JOURNAL_MAX_AGE=25*60*1000;
export function validatePrivateJournal(value){
 const v=value,e=v?.expected;
 if(!v||v.schema!==1||!/^[a-f0-9]{32}$/.test(v.jobId||'')||
    !Number.isSafeInteger(v.createdAt)||v.createdAt<=0||typeof v.releaseOnly!=='boolean'||
    !e||!/^[a-f0-9]{64}$/.test(e.projectSha256||'')||
    !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,230}\.tex$/.test(e.main||'')||
    !['pdflatex','xelatex','lualatex','latex-dvips'].includes(e.engine))
  throw Error('本机原生任务记录格式无效。');
 return {schema:1,jobId:v.jobId,createdAt:v.createdAt,releaseOnly:v.releaseOnly,
  expected:{projectSha256:e.projectSha256,main:e.main,engine:e.engine}};
}
export function createPrivateJournal(storage){
 function read(){
  const raw=storage.getItem(PRIVATE_JOURNAL_KEY);
  if(raw===null)return null;
  if(typeof raw!=='string'||raw.length>2048)throw Error('本机原生任务记录超限。');
  return validatePrivateJournal(JSON.parse(raw));
 }
 function write(value,expectedId){
  const current=read(),next=validatePrivateJournal(value);
  if((current?.jobId??null)!==expectedId||expectedId!==null&&next.jobId!==expectedId)
   throw Error('本机原生任务记录已被其他页面更新。');
  storage.setItem(PRIVATE_JOURNAL_KEY,JSON.stringify(next));
  return next;
 }
 function remove(expectedId){
  const current=read();
  if(!current)return;
  if(current.jobId!==expectedId)throw Error('本机原生任务记录已被其他页面更新。');
  storage.removeItem(PRIVATE_JOURNAL_KEY);
 }
 return {read,write,remove};
}
// Web Locks 在同源标签页之间串行化完整任务，不是服务端分布式锁。
export async function withPrivateJournalLock(locks,action){
 if(!locks?.request)return {acquired:true,value:await action(),persistent:false};
 return locks.request(PRIVATE_JOURNAL_LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return {acquired:false,persistent:true};
  return {acquired:true,persistent:true,value:await action()};
 });
}
