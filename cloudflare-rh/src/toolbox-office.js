// Reflow extracted PDF text into native OOXML, not visual or table reconstruction.
import {generateLocalOffice} from './latex-ai-office-local.js';
const mime={docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const fail=m=>{throw Error(m)};
function pieces(s,max){const out=[];let part='';for(const ch of s){if(part.length+ch.length>max){out.push(part);part=''}part+=ch}if(part)out.push(part);return out}
export function pdfOfficeSpec(target,pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>40)fail('页数范围1–40');
 if(pages.some(p=>!Number.isInteger(p.page)||p.page<1||!Array.isArray(p.lines)||p.lines.some(s=>typeof s!=='string')))fail('页文本结构无效');
 if(!pages.some(p=>p.lines.some(s=>s.trim())))fail('没有可提取文字；扫描件需OCR，本工具不提供');
 const clean=pages.map(p=>({page:p.page,lines:p.lines.map(s=>s.replace(/[\u0000-\u001f\ufffe\uffff]/gu,' ').trim()).filter(Boolean)}));
 if(clean.reduce((n,p)=>n+p.lines.reduce((a,s)=>a+s.length,0),0)>40000)fail('文字总量超过4万字符，请减少页数');
 if(target==='docx'){
  const blocks=clean.flatMap(p=>[{kind:'heading',text:'原 PDF 第 '+p.page+' 页'},...(p.lines.length?p.lines.flatMap(s=>pieces(s,1800)).map(text=>({kind:'paragraph',text})):[{kind:'paragraph',text:'（无可提取文字）'}])]);
  if(blocks.length>150)fail('段落超过150，请减少页数');return {title:'PDF 文本重排',blocks,pageNumbers:true};
 }
 if(target==='xlsx'){
  const rows=[['原页码','行序','文字（非表格识别）']];
  for(const p of clean){if(!p.lines.length)rows.push([p.page,0,'（无可提取文字）']);else for(const [i,s] of p.lines.entries())for(const part of pieces(s,480))rows.push([p.page,i+1,part])}
  if(rows.length>200)fail('文字行超过199，请减少页数');return {sheets:[{name:'PDF 文本',rows}]};
 }
 if(target==='pptx'){
  const slides=[];
  for(const p of clean){const chunks=p.lines.flatMap(s=>pieces(s,60));if(!chunks.length)chunks.push('（无可提取文字）');for(let i=0;i<chunks.length;i+=3)slides.push({title:'原 PDF 第 '+p.page+' 页 · '+(Math.floor(i/3)+1),bullets:chunks.slice(i,i+3)})}
  if(slides.length>30)fail('重排后超过30张幻灯片，请减少页数');return {title:'PDF 文本重排',slides};
 }
 fail('未知 Office 格式');
}
export function pdfOffice(target,pages){
 const result=generateLocalOffice(target,pdfOfficeSpec(target,pages));
 return {blob:new Blob([result.bytes],{type:mime[target]}),name:'rhmath-pdf-text.'+target};
}


// Read only bounded XML from OOXML. No external links, embedded objects, formula evaluation,
// macros or HTML execution. The PDF output is an explicitly labeled raster text report.
import {unzipSync,strFromU8} from 'fflate';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',REL='http://schemas.openxmlformats.org/package/2006/relationships';
const MAX_XML=12*1024*1024;
const all=(e,ns,tag)=>Array.from(e.getElementsByTagNameNS(ns,tag));
const direct=(e,ns,tag)=>Array.from(e.children).filter(x=>x.namespaceURI===ns&&x.localName===tag);
function officeXml(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<4||bytes.length>8*1024*1024||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)fail('请选择8 MB以内的 OOXML ZIP 文件');
 let count=0,total=0;const seen=new Set();
 const files=unzipSync(bytes,{filter:f=>{
  if(++count>1500||seen.has(f.name))fail('ZIP条目重复或过多');seen.add(f.name);
  if(!/^(?:\[Content_Types\]\.xml|_rels\/\.rels|word\/document\.xml|xl\/(?:workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)|ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/[^/]+\.xml))$/.test(f.name))return false;
  if(!Number.isSafeInteger(f.originalSize)||f.originalSize<1||f.originalSize>4*1024*1024||(total+=f.originalSize)>MAX_XML)fail('XML解压预算超限');
  return true;
 }});
 return path=>{
  const b=files[path];if(!b||b.length>4*1024*1024)fail('缺少或超限的Office部件：'+path);
  const s=new TextDecoder('utf-8',{fatal:true}).decode(b);
  if(/<!DOCTYPE|<!ENTITY/i.test(s))fail('不允许DTD及实体声明');
  const xml=new DOMParser().parseFromString(s,'application/xml');if(xml.getElementsByTagName('parsererror').length)fail('Office XML无效');
  return xml;
 };
}
function related(read,path,base,kind){
 const rel=read(path),out=new Map();
 for(const e of all(rel,REL,'Relationship')){
  if(e.getAttribute('Type')!==R+'/'+kind)continue;
  const id=e.getAttribute('Id'),target=e.getAttribute('Target')||'';
  if(!id||out.has(id)||e.getAttribute('TargetMode')==='External')fail('不支持外部或重复的文档关系');
  const absolute=target.startsWith('/')?target.slice(1):base+'/'+target;
  const pattern=kind==='worksheet'?/^xl\/worksheets\/[^/\\]+\.xml$/:/^ppt\/slides\/[^/\\]+\.xml$/;
  if(!pattern.test(absolute)||absolute.includes('..')||absolute.includes('%'))fail('不支持此Office部件路径');out.set(id,absolute);
 }
 return out;
}
export function officeText(bytes,kind){
 const read=officeXml(bytes),groups=[];
 const add=(title,lines)=>groups.push({title,lines});
 if(kind==='docx'){
  const xml=read('word/document.xml'),body=all(xml,W,'body')[0];if(!body)fail('Word正文缺失');
  add('Word 正文（含表格内段落）',all(body,W,'p').map(p=>all(p,W,'t').map(t=>t.textContent).join('')).filter(Boolean));
 }else if(kind==='xlsx'){
  const wb=read('xl/workbook.xml'),sheets=all(wb,S,'sheet'),rels=related(read,'xl/_rels/workbook.xml.rels','xl','worksheet');
  if(!sheets.length||sheets.length>12)fail('工作表数量范围1–12');let shared=null;
  for(const sheet of sheets){
   const path=rels.get(sheet.getAttributeNS(R,'id'));if(!path)fail('工作表关系缺失');
   const xml=read(path),rows=all(xml,S,'row'),lines=[];
   if(rows.length>500)fail('每表最多500行');
   for(const row of rows){
    const cells=direct(row,S,'c');if(cells.length>40)fail('每行最多40个非空单元格');
    const vals=[];
    for(const c of cells){
     const t=c.getAttribute('t'),f=direct(c,S,'f')[0],v=direct(c,S,'v')[0]?.textContent??'';
     let value=v;
     if(t==='s'){
      if(!shared)shared=all(read('xl/sharedStrings.xml'),S,'si').map(si=>all(si,S,'t').map(x=>x.textContent).join(''));
      const i=Number(v);if(!/^\d+$/.test(v)||!Number.isSafeInteger(i)||i>=shared.length)fail('共享字符串索引无效');value=shared[i];
     }else if(t==='inlineStr')value=all(c,S,'t').map(x=>x.textContent).join('');
     else if(t==='b')value=v==='1'?'TRUE':'FALSE';
     if(f)value='公式='+f.textContent+(v!==''?'；缓存值='+v:'；无缓存值');
     if(value!=='')vals.push((c.getAttribute('r')||'?')+': '+value);
    }
    if(vals.length)lines.push(vals.join(' | '));
   }
   add('工作表：'+(sheet.getAttribute('name')||'未命名'),lines);
  }
 }else if(kind==='pptx'){
  const pres=read('ppt/presentation.xml'),ids=all(pres,P,'sldId'),rels=related(read,'ppt/_rels/presentation.xml.rels','ppt','slide');
  if(!ids.length||ids.length>30)fail('幻灯片数量范围1–30');
  for(const [i,e] of ids.entries()){
   const path=rels.get(e.getAttributeNS(R,'id'));if(!path)fail('幻灯片关系缺失');
   const xml=read(path);add('幻灯片 '+(i+1),all(xml,A,'p').map(p=>all(p,A,'t').map(t=>t.textContent).join('')).filter(Boolean));
  }
 }else fail('不支持的Office格式');
 if(!groups.some(g=>g.lines.some(v=>v.trim())))fail('无可提取文字，图片和图形无法重排');
 if(groups.reduce((n,g)=>n+g.title.length+g.lines.reduce((s,l)=>s+l.length,0),0)>40000)fail('文字总量超过4万字符');
 return groups;
}
export async function officeToPdf(kind,file,jpegPdf){
 if(!(file instanceof File)||!file.name.toLowerCase().endsWith('.'+kind)||!file.size||file.size>8*1024*1024)fail('请选择8 MB以内的 .'+kind+' 文件');
 const groups=officeText(new Uint8Array(await file.arrayBuffer()),kind),pages=[],w=1000,h=1414,margin=60,lh=31;
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(!x)fail('Canvas不可用');
 let y=0;
 const start=()=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#173a52';x.font='bold 24px sans-serif';x.fillText('RHMath · Office 内容重排（非原始版式）',margin,65);x.fillStyle='#222';x.font='22px sans-serif';y=115};
 const flush=async()=>{if(pages.length>=20)fail('重排超过20页，请拆分源文档');x.fillStyle='#555';x.font='18px sans-serif';x.fillText('第 '+(pages.length+1)+' 页 · 图像PDF，不保留可搜索文字',margin,h-42);const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PDF图像编码失败')),'image/jpeg',.9));pages.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:w,height:h,pageWidth:595.28,pageHeight:841.89});start()};
 const line=async s=>{if(y>h-100)await flush();x.fillStyle='#222';x.font='22px sans-serif';x.fillText(s,margin,y);y+=lh};
 start();
 for(const g of groups){
  for(const s of [g.title,...(g.lines.length?g.lines:['（无可提取文字）']),'']){
   let current='',width=0;for(const ch of s.replace(/[\u0000-\u001f]/g,' ')){const a=x.measureText(ch).width;if(current&&width+a>w-2*margin){await line(current);current='';width=0}current+=ch;width+=a}await line(current);
  }
 }
 if(y>115)await flush();
 c.width=c.height=1;
 return [{blob:jpegPdf(pages),name:'rhmath-'+kind+'-text-report.pdf'}];
}

// User-specified grid OCR; always inline text, never formulas or automatic numeric conversion.
export function ocrTableWorkbook(cells){
 if(!Array.isArray(cells)||cells.length<1||cells.length>12||!Array.isArray(cells[0])||cells[0].length<1||cells[0].length>10||cells.length*cells[0].length>36||cells.some(row=>!Array.isArray(row)||row.length!==cells[0].length||row.some(s=>typeof s!=='string'||s.length>480||/[\u0000-\u001f\ufffe\uffff]/u.test(s))))fail('OCR表格结构无效');
 const headings=Array.from({length:cells[0].length},(_,i)=>'列 '+(i+1));
 const result=generateLocalOffice('xlsx',{sheets:[{name:'OCR待核对',rows:[headings,...cells]}]});
 return {blob:new Blob([result.bytes],{type:mime.xlsx}),name:'rhmath-ocr-table.xlsx'};
}
