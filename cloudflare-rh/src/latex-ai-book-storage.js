// Explicit opt-in local generated manuscript. No runtime credentials or raw input data.
import {openProjectDatabase,projectTransaction} from '../latex-workbench/quick/persistence.mjs';
import {validateBookCheckpoint} from './latex-ai-book.js';
const DB='rhmath-ai-book-local',STORE='checkpoints',KEY='active';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function validateStoredBook(row){
 if(!row||row.version!==1||typeof row.revision!=='string'||!/^[a-f0-9-]{36}$/.test(row.revision)||!hex(row.fingerprint)||!hex(row.scopeHash))throw Error('本机分章记录无效。');
 const checkpoint=validateBookCheckpoint(row.checkpoint);
 if(JSON.stringify(checkpoint).length>700000)throw Error('本机分章记录超过容量。');
 return {version:1,revision:row.revision,fingerprint:row.fingerprint,scopeHash:row.scopeHash,checkpoint};
}
export function requireBookRevision(current,expected){
 if((current?.revision??null)!==expected)throw Error('另一标签页或任务已更新分章进度；请先载入本机记录，不覆盖旧成果。');
}
function open(){return openProjectDatabase(DB,STORE,{unsupported:'浏览器不支持本机分章保存。',failed:'打开分章存储失败。',blocked:'分章数据库被其他标签页阻塞。'})}
function transact(mode,action){return projectTransaction(open,STORE,mode,s=>s.get(KEY),action,'分章存储事务中断。')}
export function loadStoredBook(){return transact('readonly',(_s,current)=>current?validateStoredBook(current):null)}
export function saveStoredBook({fingerprint,scopeHash,checkpoint},expected){
 const row=validateStoredBook({version:1,revision:crypto.randomUUID(),fingerprint,scopeHash,checkpoint});
 return transact('readwrite',(store,current)=>{requireBookRevision(current,expected);store.put(row,KEY);return row.revision});
}
export function deleteStoredBook(expected){
 return transact('readwrite',(store,current)=>{requireBookRevision(current,expected);store.delete(KEY);return null});
}
export async function bookScopeHash(scope){
 if(typeof scope!=='string'||scope.length>4096)throw Error('模型范围无效。');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope))),b=>b.toString(16).padStart(2,'0')).join('');
}
