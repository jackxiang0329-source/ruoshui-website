// Bounded local OOXML reading; no formula execution, rendering, macros or external links.
import {inspectArchive,extractArchive} from '../latex-workbench/quick/zip-reader.mjs';
import {portableProjectPath} from '../latex-workbench/quick/project-import.mjs';
const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL='http://schemas.openxmlformats.org/package/2006/relationships';
const elements=(node,ns,name)=>Array.from(node.getElementsByTagNameNS(ns,name));
const children=(node,ns,name)=>Array.from(node.children||[]).filter(n=>n.namespaceURI===ns&&n.localName===name);
const direct=(node,ns,name)=>children(node,ns,name)[0];
const text=(node,ns,name)=>elements(node,ns,name).map(n=>n.textContent).join('');
const LIMIT=120000,encoder=new TextEncoder();
export function officePartPath(base,target){
 if(typeof target!=='string'||!target||/[\\:%?#\x00-\x1f\x7f]/.test(target)||target.startsWith('//'))throw Error('不支持的 OOXML 关系路径。');
 const path=target.startsWith('/')?target.slice(1):base+'/'+target;
 if(portableProjectPath(path)!==path||!path.startsWith(base+'/'))throw Error('OOXML 关系超出文档范围。');
 return path;
}
export function workbookCell(cell,shared=[]){
 const ref=cell.getAttribute('r'),type=cell.getAttribute('t')||'n',f=direct(cell,S,'f'),v=direct(cell,S,'v');
 if(!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(ref||''))throw Error('工作表单元格坐标无效。');
 const raw=v?.textContent??null;let value=raw;
 if(type==='s'){
  if(!/^(?:0|[1-9]\d*)$/.test(raw??'')||!Number.isSafeInteger(Number(raw))||Number(raw)>=shared.length)throw Error('共享字符串索引无效。');
  value=shared[Number(raw)];
 }else if(type==='inlineStr')value=text(cell,S,'t');
 else if(type==='b'){if(!['0','1'].includes(raw))throw Error('布尔单元格无效。');value=raw==='1'}
 else if(!['n','str','e','d'].includes(type))throw Error('不支持的单元格类型。');
 const out={cell:ref,type,value};
 if(f){out.formula=f.textContent;out.formulaType=f.getAttribute('t')||'normal';out.cached=raw!==null;const index=f.getAttribute('si');if(index!==null)out.sharedFormulaIndex=index;const range=f.getAttribute('ref');if(range!==null)out.formulaRange=range}
 return out;
}
function orderedParts(doc,rels,{ns,tag,base,type,prefix,max}){
 const entries=elements(doc,ns,tag);
 if(!entries.length||entries.length>max)throw Error('工作表或幻灯片数量超限或为空。');
 const relations=new Map();
 for(const rel of elements(rels,REL,'Relationship')){
  const id=rel.getAttribute('Id');if(!id||relations.has(id))throw Error('OOXML 关系 ID 无效。');relations.set(id,rel);
 }
 const used=new Set();
 return entries.map((entry,i)=>{
  const id=entry.getAttributeNS(R,'id'),rel=relations.get(id);
  if(!rel||rel.getAttribute('TargetMode')==='External'||rel.getAttribute('Type')!==R+'/'+type)throw Error('缺少内部文档关系或类型不受支持。');
  const path=officePartPath(base,rel.getAttribute('Target'));
  if(!path.startsWith(prefix)||!path.endsWith('.xml')||used.has(path))throw Error('内部文档关系路径无效或重复。');
  used.add(path);return {entry,path,index:i+1};
 });
}
export function orderedWorkbookParts(doc,rels){return orderedParts(doc,rels,{ns:S,tag:'sheet',base:'xl',type:'worksheet',prefix:'xl/worksheets/',max:20})}
export function orderedSlideParts(doc,rels){return orderedParts(doc,rels,{ns:P,tag:'sldId',base:'ppt',type:'slide',prefix:'ppt/slides/',max:40})}
export function slideText(doc){
 const paragraphs=elements(doc,A,'p').map(p=>text(p,A,'t')).filter(v=>v.trim());
 const unsupported=elements(doc,P,'pic').length+elements(doc,P,'graphicFrame').length+elements(doc,P,'oleObj').length+elements(doc,'http://schemas.openxmlformats.org/officeDocument/2006/math','oMath').length;
 return {paragraphs,nonTextObjects:unsupported,needsReview:unsupported>0||!paragraphs.length};
}
export async function extractOfficeText(file,kind,signal){
 const bytes=new Uint8Array(await file.arrayBuffer());signal.throwIfAborted();
 const entries=inspectArchive(bytes,{maxArchive:20*1024*1024,maxBytes:32*1024*1024,maxFiles:512,pathOf:portableProjectPath});
 const parts=new Map(entries.map(e=>[e.name,e]));const decoder=new TextDecoder('utf-8',{fatal:true});let consumed=0;
 async function xml(path){
  const part=parts.get(path);
  if(!part||part.size>4*1024*1024||(consumed+=part.size)>16*1024*1024)throw Error('OOXML 缺少必要部件或 XML 过大：'+path);
  const [[,data]]=await extractArchive([part]);signal.throwIfAborted();
  const source=decoder.decode(data);if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('OOXML XML 含不受支持的声明。');
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('OOXML XML 无效：'+path);
  return doc;
 }
 const lines=[];let size=0;
 const append=value=>{const line=typeof value==='string'?value:JSON.stringify(value);size+=encoder.encode(line).length+1;if(size>LIMIT)throw Error('Office 提取文字超过120 KB，请拆分资料。');lines.push(line)};
 if(kind==='xlsx'){
  const workbook=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels');
  const shared=parts.has('xl/sharedStrings.xml')?elements(await xml('xl/sharedStrings.xml'),S,'si').map(n=>text(n,S,'t')):[];
  append('（Excel 单元格数据：含隐藏工作表；不计算公式，仅保留公式与原文件缓存值。数值为原始存储值，日期、百分比、单位及显示格式需核对；图表和外部链接不解析。）');
  let count=0;
  for(const {entry,path,index} of orderedWorkbookParts(workbook,rels)){
   const doc=await xml(path),cells=elements(doc,S,'c');
   if((count+=cells.length)>5000)throw Error('Excel 最多读取5000个单元格，请拆分。');
   append({sheet:index,name:entry.getAttribute('name'),visibility:entry.getAttribute('state')||'visible',cellCount:cells.length});
   const seen=new Set();
   for(const c of cells){const row=workbookCell(c,shared);if(seen.has(row.cell))throw Error('工作表存在重复单元格坐标。');seen.add(row.cell);append(row)}
  }
  if(!count)throw Error('Excel 没有可读取的单元格。');
 }else if(kind==='pptx'){
  const presentation=await xml('ppt/presentation.xml'),rels=await xml('ppt/_rels/presentation.xml.rels');
  append('（PowerPoint 按原演示顺序提取文字，包含隐藏幻灯片。未还原版式、图像、图表、公式、动画、备注及阅读顺序；复杂页面请另存 PDF 视觉识别。）');
  let paragraphs=0;
  for(const {path,index} of orderedSlideParts(presentation,rels)){
   const doc=await xml(path),slide=slideText(doc);paragraphs+=slide.paragraphs.length;
   append({slide:index,hidden:doc.documentElement.getAttribute('show')==='0',...slide});
  }
  if(!paragraphs)throw Error('演示文稿没有可提取文字，请另存 PDF 后视觉识别。');
 }else throw Error('不支持的 Office 格式。');
 signal.throwIfAborted();return lines.join('\n');
}
