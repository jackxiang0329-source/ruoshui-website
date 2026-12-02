// 本机任务日志只保存恢复所需元数据，不含令牌、源码、PDF 或日志。
export const PRIVATE_JOURNAL_KEY='rhmath-private-task-v1';
export const PRIVATE_JOURNAL_LOCK='rhmath-private-task-v1';
export const PRIVATE_JOURNAL_MAX_AGE=25*60*1000;
// Shared browser boundary for native ASCII relative TeX entry paths.
// Match the gateway's bounded path rule; no normalization or path rewriting.
export function nativeMainPath(value){
 if(typeof value!=='string'||value.length>512||/[^A-Za-z0-9_./-]/.test(value))return false;
 const parts=value.split('/'),file=parts.pop();
 return parts.length<20&&/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,230}\.tex$/.test(file)&&
 parts.every(p=>p.length<=240&&/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(p)&&!p.endsWith('.'));
}
// Store compact source basenames rather than repeated long directory paths.
export function nativeGraphicsSources(value,main){
 if(!Array.isArray(value)||value.length>12||!nativeMainPath(main))throw Error('原生绘图构建记录格式无效。');
 const mainStem=main.split('/').at(-1).slice(0,-4).toLowerCase(),seen=new Set();
 return value.map(source=>{
  if(typeof source!=='string'||/[^A-Za-z0-9_.-]/.test(source)||!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,79}\.(mp|asy|svg|eps)$/.test(source))throw Error('原生绘图构建记录格式无效。');
  const stem=source.split('.')[0].toLowerCase();
  if(stem===mainStem||seen.has(stem))throw Error('原生绘图构建记录格式无效。');
  seen.add(stem);
  return source;
 });
}
export function validatePrivateJournal(value){
 const v=value,e=v?.expected;
 if(!v||v.schema!==1||typeof v.jobId!=='string'||!/^[a-f0-9]{32}$/.test(v.jobId)||
    !Number.isSafeInteger(v.createdAt)||v.createdAt<=0||typeof v.releaseOnly!=='boolean'||
    !e||typeof e.projectSha256!=='string'||!/^[a-f0-9]{64}$/.test(e.projectSha256)||
    !nativeMainPath(e.main)||
    !['pdflatex','xelatex','lualatex','latex-dvips'].includes(e.engine)||
    (e.minted!==undefined&&(typeof e.minted!=='boolean'||e.minted&&e.engine==='latex-dvips'))||
    (e.index!==undefined&&!['makeindex','xindy-english','xindy-german-duden'].includes(e.index))||
    (e.glossaries!==undefined&&typeof e.glossaries!=='boolean')||
    (e.tlpdbSha256!==undefined&&(typeof e.tlpdbSha256!=='string'||!/^[a-f0-9]{64}$/.test(e.tlpdbSha256))))
  throw Error('本机原生任务记录格式无效。');
 const record={schema:1,jobId:v.jobId,createdAt:v.createdAt,releaseOnly:v.releaseOnly,
  expected:{projectSha256:e.projectSha256,main:e.main,engine:e.engine,
   ...(e.minted!==undefined?{minted:e.minted}:{}),
   ...(e.index!==undefined?{index:e.index}:{}),
   ...(e.glossaries!==undefined?{glossaries:e.glossaries}:{}),
   ...(e.graphics!==undefined?{graphics:nativeGraphicsSources(e.graphics,e.main)}:{}),
   ...(e.tlpdbSha256!==undefined?{tlpdbSha256:e.tlpdbSha256}:{})}};
 if(v.upload!==undefined){
  const u=v.upload;
  if(v.releaseOnly||!u||typeof u.sha256!=='string'||!/^[a-f0-9]{64}$/.test(u.sha256)||
     !Number.isSafeInteger(u.size)||u.size<22||u.size>22*1024*1024)throw Error('本机分块恢复记录格式无效。');
  record.upload={sha256:u.sha256,size:u.size};
 }
 return record;
}
export function createPrivateJournal(storage){
 function decode(raw){
  if(raw===null)return null;
  if(typeof raw!=='string'||raw.length>2048)throw Error('本机原生任务记录超限。');
  let value;
  try{value=JSON.parse(raw)}catch{throw Error('本机原生任务记录 JSON 无效。')}
  return validatePrivateJournal(value);
 }
 function read(){return decode(storage.getItem(PRIVATE_JOURNAL_KEY))}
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
 function removeInvalid(){
  // Do not delete a valid record, even if an earlier read failed.
  const raw=storage.getItem(PRIVATE_JOURNAL_KEY);
  try{decode(raw)}catch{storage.removeItem(PRIVATE_JOURNAL_KEY);return}
  throw Error('当前任务记录有效，请使用正常放弃入口。');
 }
 return {read,write,remove,removeInvalid};
}
// Web Locks 在同源标签页之间串行化完整任务，不是服务端分布式锁。
export async function withPrivateJournalLock(locks,action){
 if(!locks?.request)return {acquired:true,value:await action(),persistent:false};
 return locks.request(PRIVATE_JOURNAL_LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)return {acquired:false,persistent:true};
  return {acquired:true,persistent:true,value:await action()};
 });
}
