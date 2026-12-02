import {parseSync,decodeSync} from '../latex-workbench/quick/synctex.mjs';
export const SYNC_LIMIT=24*1024*1024;
export function boundedSync(value){return typeof value==='string'&&value.length>0&&value.length<=SYNC_LIMIT?value:null}
export function sourceLine(text,offset){
 if(!Number.isSafeInteger(offset)||offset<0||offset>text.length)return null;
 let line=1;for(let i=0;i<offset;i++)if(text.charCodeAt(i)===10)line++;
 return line;
}
export function locateSync(raw,identity,visibleSource,mode){
 if(!boundedSync(raw))return {points:[],message:'引擎未返回可用 SyncTeX（或超过 24 Mi 字符上限）。'};
 if(mode!=='tex'||identity.doc!==visibleSource)return {points:[],message:'编译源码与编辑正文不完全相同；仅可下载原始 SyncTeX 和生成的 TeX，不猜测行号。'};
 try{return {points:parseSync(raw,[identity.name,...identity.files.keys()],identity.name),message:'支持原始源码的近似双向定位；仅匹配明确的项目文件和行。'}}
 catch(e){return {points:[],message:e.message}}
}


// Native output may use gzip and may come from a different engine/coordinate
// convention. Retain raw decoded text for download, but never guess a mapping.
export async function nativeSyncText(bytes){
 if(!bytes)return {raw:null,warning:'本次原生编译未返回 SyncTeX。'};
 if(!(bytes instanceof Uint8Array)||bytes.length<2||bytes[0]!==31||bytes[1]!==139)return {raw:null,warning:'原生 SyncTeX 不是有效 gzip 数据；请保留结果 ZIP。'};
 try{
  const raw=boundedSync(await decodeSync(bytes));
  return raw?{raw,warning:''}:{raw:null,warning:'原生 SyncTeX 为空或超过解压上限；请保留结果 ZIP。'};
 }catch(e){return {raw:null,warning:'原生 SyncTeX 无法安全解压：'+String(e?.message||e).slice(0,300)+'。PDF 仍可使用，原始文件保留在结果 ZIP。'}}
}
