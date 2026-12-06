// Non-raster page editing. Uses pinned PDF-lib, loaded only when this tool executes.
// Encrypted PDFs and signature/form preservation are not promised; never bypass password checks.
import {PDFDocument,StandardFonts,degrees,rgb} from './pdf-lib.mjs';
const fail=m=>{throw Error(m)};
const MAX=20*1024*1024;
const finite=(x,min,max)=>{if(String(x).trim()==='')fail('缺少数值');const n=Number(x);if(!Number.isFinite(n)||n<min||n>max)fail('数值范围 '+min+'–'+max);return n};
async function load(f){if(!(f instanceof File)||!f.size||f.size>MAX)fail('请选择20 MB以内PDF');const bytes=new Uint8Array(await f.arrayBuffer());if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')fail('不是PDF');return PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false,throwOnInvalidObject:true})}
function indexes(s,n){if(n<1||n>1000)fail('输入页数范围1–1000');if(!String(s).trim()){if(n>100)fail('单次最多100页，请指定页码');return Array.from({length:n},(_,i)=>i)}
 const out=[];for(const part of String(s).split(',')){const m=part.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m)fail('页码格式：1,3-5');const a=Number(m[1]),b=Number(m[2]||a);if(a<1||b<a||b>n||b-a>99)fail('页码超限');for(let i=a;i<=b;i++)out.push(i-1);if(out.length>100)fail('单次最多100页')}return out}
function unsigned(v){return finite(v,0,14400)}
async function output(doc,name){const bytes=await doc.save({useObjectStreams:true,addDefaultPage:false});if(bytes.length>80*1024*1024)fail('输出超过80 MB');return [{blob:new Blob([bytes],{type:'application/pdf'}),name}]}
async function markImage(doc,text){if(!text.trim()||[...text].length>100)fail('水印长度1–100字符');const c=document.createElement('canvas');c.width=1200;c.height=160;const x=c.getContext('2d');x.font='64px sans-serif';x.fillStyle='#333333';x.textAlign='center';x.textBaseline='middle';x.fillText(text,600,80,1160);const b=await new Promise((resolve,reject)=>c.toBlob(v=>v?resolve(v):reject(Error('水印编码失败')),'image/png'));return doc.embedPng(await b.arrayBuffer())}
export async function processPdfEdit(id,values){
 if(id==='pdf-merge'){
  const files=Array.from(values[0]||[]);if(!files.length||files.length>20||files.reduce((n,f)=>n+f.size,0)>MAX)fail('最多20份PDF，总大小20 MB');
  const doc=await PDFDocument.create();let total=0;for(const file of files){const src=await load(file),indices=indexes('',src.getPageCount());total+=indices.length;if(total>100)fail('最多100页');for(const p of await doc.copyPages(src,indices))doc.addPage(p)}
  return output(doc,'rhmath-merged.pdf');
 }
 if(id==='pdf-insert'){
  const [files,position,range]=values;if(!Array.isArray(files)||files.length!==2||files.reduce((n,f)=>n+f.size,0)>MAX)fail('请选择两份PDF，总大小20 MB以内');
  const base=await load(files[0]),src=await load(files[1]),n=base.getPageCount(),at=finite(position,0,n);
  if(n<1||n>100||!Number.isInteger(at))fail('基础PDF最多100页，插入位置须为整数');
  const take=indexes(range,src.getPageCount());if(n+take.length>100)fail('合计最多100页');
  const copied=await base.copyPages(src,take);for(let i=0;i<copied.length;i++)base.insertPage(at+i,copied[i]);
  return output(base,'rhmath-inserted.pdf');
 }
 const [input,...args]=values,doc=await load(input),n=doc.getPageCount();if(n<1||n>1000)fail('输入页数范围1–1000');
 if(id==='pdf-split'||id==='pdf-reorder'){
  const indices=indexes(args[0],n),dest=await PDFDocument.create();for(const page of await dest.copyPages(doc,indices))dest.addPage(page);return output(dest,id==='pdf-split'?'rhmath-extracted.pdf':'rhmath-reordered.pdf');
 }
 if(id==='pdf-metadata-edit'){
  const [title,author,subject,keywords,creator]=args;for(const x of args)if(x.length>2000)fail('元数据字段最多2000字符');
  doc.setTitle(title);doc.setAuthor(author);doc.setSubject(subject);doc.setKeywords(keywords.split(',').map(s=>s.trim()).filter(Boolean));doc.setCreator(creator);return output(doc,'rhmath-metadata.pdf');
 }
 const indices=indexes(args[0],n);
 if(id==='pdf-rotate'){const angle=finite(args[1],-270,270);if(angle%90)fail('旋转须为90度倍数');for(const i of new Set(indices)){const p=doc.getPage(i);p.setRotation(degrees(((p.getRotation().angle+angle)%360+360)%360))}}
 else if(id==='pdf-crop'){const [left,bottom,right,top]=args.slice(1).map(unsigned);for(const i of new Set(indices)){const p=doc.getPage(i),box=p.getCropBox(),w=box.width-left-right,h=box.height-bottom-top;if(w<1||h<1)fail('裁剪后页面过小');p.setCropBox(box.x+left,box.y+bottom,w,h)}}
 else if(id==='pdf-resize'){const width=finite(args[1],10,14400),height=finite(args[2],10,14400);for(const i of new Set(indices)){const p=doc.getPage(i),size=p.getSize();p.scale(width/size.width,height/size.height);p.setSize(width,height)}}
 else if(id==='pdf-number'){const size=finite(args[1],6,40),first=finite(args[2],1,1000000);if(!Number.isInteger(first))fail('起始页码须为整数');const font=await doc.embedFont(StandardFonts.Helvetica);let count=0;for(const i of new Set(indices)){const p=doc.getPage(i),box=p.getCropBox(),label=String(first+count++),w=font.widthOfTextAtSize(label,size);p.drawText(label,{x:box.x+(box.width-w)/2,y:box.y+12,size,font,color:rgb(.15,.15,.15)})}}
 else if(id==='pdf-sign-appearance'){
  const [_,text,left,bottom,width]=args,fx=finite(left,0,100)/100,fy=finite(bottom,0,100)/100,fw=finite(width,5,95)/100;
  const image=await markImage(doc,text);
  for(const i of new Set(indices)){const p=doc.getPage(i),box=p.getCropBox(),w=box.width*fw,h=w*image.height/image.width,x=box.x+box.width*fx,y=box.y+box.height*fy;if(fx+fw>1||y+h>box.y+box.height)fail('签名超出页面裁剪框');p.drawImage(image,{x,y,width:w,height:h})}
 }
 else if(id==='pdf-watermark'){const image=await markImage(doc,args[1]),size=finite(args[2],5,95)/100,opacity=finite(args[3],.05,1);for(const i of new Set(indices)){const p=doc.getPage(i),box=p.getCropBox(),w=box.width*size,h=w*image.height/image.width;p.drawImage(image,{x:box.x+(box.width-w)/2,y:box.y+(box.height-h)/2,width:w,height:h,opacity})}}
 else fail('未知PDF编辑工具');
 return output(doc,'rhmath-edited.pdf');
}
