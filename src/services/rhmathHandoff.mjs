// One-way, opt-in handoff from the existing chat application. No API keys or history.
export const CHAT_ORIGIN='https://sqrs.pages.dev';
export const RHMATH_ORIGIN='https://rhmath.pages.dev';
export const RHMATH_HANDOFF_LIMIT=96000;
export const validHandoffNonce=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
export function handoffUrl(nonce){
 if(!validHandoffNonce(nonce))throw Error('无效交接标识。');
 return RHMATH_ORIGIN+'/latex.html#chat-handoff='+nonce;
}
export function handoffNonce(hash){
 const m=/^#chat-handoff=([a-f0-9]{32})$/.exec(hash);
 return m?.[1]??null;
}
export function validateHandoffText(value){
 if(typeof value!=='string'||!value.trim())throw Error('没有可交接的正文。');
 if(value.length>RHMATH_HANDOFF_LIMIT)throw Error('正文超过96 KB交接上限，请下载后按章节导入。');
 // Count UTF-8 bytes without a browser API dependency.
 let size=0;for(const c of value){const n=c.codePointAt(0);size+=n<=127?1:n<=2047?2:n<=65535?3:4}
 if(size>RHMATH_HANDOFF_LIMIT)throw Error('正文超过96 KB交接上限，请下载后按章节导入。');
 return value;
}
export function handoffPacket(nonce,text){
 if(!validHandoffNonce(nonce))throw Error('无效交接标识。');
 return {kind:'rhmath:document',version:1,nonce,text:validateHandoffText(text)};
}
export function readHandoffPacket(value,nonce){
 if(!value||typeof value!=='object'||value.kind!=='rhmath:document'||value.version!==1||!validHandoffNonce(nonce)||value.nonce!==nonce||Object.keys(value).some(k=>!['kind','version','nonce','text'].includes(k)))throw Error('无效或不匹配的交接数据。');
 return validateHandoffText(value.text);
}
export function isHandoffSignal(value,kind,nonce){
 return !!value&&typeof value==='object'&&value.kind===kind&&value.version===1&&validHandoffNonce(nonce)&&value.nonce===nonce;
}

// Separate task packets from reference documents; legacy document packets remain unchanged.
export function handoffTaskPacket(nonce,text){
 if(!validHandoffNonce(nonce))throw Error('无效交接标识。');
 return {kind:'rhmath:task',version:1,nonce,text:validateHandoffText(text)};
}
export function readHandoffEnvelope(value,nonce){
 if(value?.kind==='rhmath:task-files'){
  if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1||!validHandoffNonce(nonce)||value.nonce!==nonce||Object.keys(value).some(k=>!['kind','version','nonce','text','files'].includes(k)))throw Error('无效的资料交接数据。');
  const files=validateHandoffFiles(value.files);
  return {intent:'task',text:validateHandoffTaskText(value.text,files),files};
 }
 if(value?.kind==='rhmath:document')return {intent:'reference',text:readHandoffPacket(value,nonce)};
 if(!value||typeof value!=='object'||Array.isArray(value)||value.kind!=='rhmath:task'||value.version!==1||!validHandoffNonce(nonce)||value.nonce!==nonce||Object.keys(value).some(k=>!['kind','version','nonce','text'].includes(k)))throw Error('无效或不匹配的任务交接数据。');
 return {intent:'task',text:validateHandoffText(value.text)};
}

// Files are structured-cloned directly between the two explicitly authorized windows.
// Do not serialize bytes into JSON, URLs, storage, or model requests.
export const RHMATH_HANDOFF_FILE_COUNT=8;
export const RHMATH_HANDOFF_FILE_BYTES=20*1024*1024;
export function validateHandoffFiles(files){
 if(!Array.isArray(files)||!files.length||files.length>RHMATH_HANDOFF_FILE_COUNT||typeof File!=='function')throw Error('一次交接须包含1–8份资料。');
 let bytes=0;const names=new Set();
 for(const file of files){
  if(!(file instanceof File)||typeof file.name!=='string'||file.name.length>200||/[/\\:\x00-\x1f\x7f]/.test(file.name)||!/^\S(?:.*\S)?\.(?:pdf|docx|xlsx|pptx|png|jpe?g|webp|txt|md|tex|bib|csv)$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<1)throw Error('存在不支持的附件名称、格式或空文件。请在出版工作台重新选材。');
  const name=file.name.normalize('NFC').toLowerCase();
  if(names.has(name))throw Error('附件名称重复，请先区分文件名称。');
  names.add(name);bytes+=file.size;
  if(bytes>RHMATH_HANDOFF_FILE_BYTES)throw Error('交接资料总计不得超过20 MiB。');
 }
 return [...files];
}
function validateHandoffTaskText(text,files){
 if(typeof text!=='string'||text.length>RHMATH_HANDOFF_LIMIT)throw Error('无效或过长的任务文字。');
 return !text.trim()&&files.length?'':validateHandoffText(text);
}
export function handoffFilesPacket(nonce,text,files){
 if(!validHandoffNonce(nonce))throw Error('无效交接标识。');
 const selected=validateHandoffFiles(files);
 return {kind:'rhmath:task-files',version:1,nonce,text:validateHandoffTaskText(text,selected),files:selected};
}
