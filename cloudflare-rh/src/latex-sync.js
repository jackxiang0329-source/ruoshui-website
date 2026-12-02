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


// Large projects use their verified compiled ZIP as the source identity,
// never a mutable editor buffer. Only readable text paths are navigable.
export function locateLargeSync(raw,catalog,main,engine){
 if(engine==='latex-dvips')return {points:[],paths:[],message:'传统 DVI/PostScript 坐标未经 PDF 验证，仅保留原始 SyncTeX。'};
 if(!boundedSync(raw))return {points:[],paths:[],message:'本次未返回可用 SyncTeX。'};
 try{
  const readable=new Set(catalog.files.filter(f=>f.readable).map(f=>f.path));
  const points=parseSync(raw,catalog.files.map(f=>f.path),main,'main').filter(p=>readable.has(p.path));
  const paths=[...new Set(points.map(p=>p.path))].sort();
  return {points,paths,message:points.length?'已匹配 '+paths.length+' 个源码文件、'+points.length+' 个定位点；仅支持标准页面的近似双向定位。':'没有可读取源码对应的定位点。'};
 }catch(e){return {points:[],paths:[],message:e.message}}
}
export function sourceLineRange(text,line){
 if(typeof text!=='string'||!Number.isSafeInteger(line)||line<1)return null;
 let start=0;
 for(let n=1;n<line;n++){const at=text.indexOf('\n',start);if(at<0)return null;start=at+1}
 const at=text.indexOf('\n',start);
 let end=at<0?text.length:at;
 if(end>start&&text.charCodeAt(end-1)===13)end--;
 return {start,end};
}
