// Local PDF processing: PDF.js rendering, JPEG-backed PDF writer. No remote document upload.
const fail=m=>{throw Error(m)};
const ascii=s=>new TextEncoder().encode(s);
const limit=20*1024*1024;
const maxPixels=8000000;
const makeCanvas=(w,h)=>{w=Math.ceil(w);h=Math.ceil(h);if(!Number.isSafeInteger(w*h)||w<1||h<1||w*h>maxPixels)fail('输出像素超限');const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const toBlob=(c,type,quality=.9)=>new Promise((resolve,reject)=>c.toBlob(b=>b?.type===type?resolve(b):reject(Error('图像编码失败')),type,quality));
const file=(blob,name,preview=false)=>({blob,name,preview});
export function jpegPdf(pages){
 if(!pages.length||pages.length>40)fail('页数范围 1–40');
 const chunks=[],offsets=[0];let length=0;
 function push(x){const b=typeof x==='string'?ascii(x):x;chunks.push(b);length+=b.byteLength;if(length>80*1024*1024)fail('PDF 输出超过80 MB')}
 function object(id,parts){offsets[id]=length;push(id+' 0 obj\n');for(const part of parts)push(part);push('\nendobj\n')}
 push('%PDF-1.4\n');
 object(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 object(2,['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>']);
 pages.forEach(({bytes,width,height,pageWidth=width,pageHeight=height},i)=>{
  if(!(bytes instanceof Uint8Array)||bytes[0]!==255||bytes[1]!==216||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>maxPixels||!Number.isFinite(pageWidth)||!Number.isFinite(pageHeight)||pageWidth<=0||pageHeight<=0||pageWidth>14400||pageHeight>14400)fail('图片页参数无效');
  const id=3+i*3,w=pageWidth.toFixed(3),h=pageHeight.toFixed(3),stream=ascii('q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im0 Do\nQ\n');
  object(id,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>']);
  object(id+1,['<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n',bytes,'\nendstream']);
  object(id+2,['<< /Length '+stream.length+' >>\nstream\n',stream,'endstream']);
 });
 const xref=length;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
function selected(s,n){if(!s.trim())return Array.from({length:n},(_,i)=>i+1);const out=[];for(const item of s.split(',')){const m=item.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m)fail('页码格式：1,3-5');const a=Number(m[1]),b=Number(m[2]||a);if(a<1||b<a||b>n||b-a>39)fail('页码超出范围');for(let i=a;i<=b;i++)out.push(i);if(out.length>40)fail('最多选择40页')}return out}
async function rgbJpeg(c){const b=await toBlob(c,'image/jpeg',.92);return {bytes:new Uint8Array(await b.arrayBuffer()),width:c.width,height:c.height}}
async function openPdf(input,password){if(!(input instanceof File)||!input.size||input.size>limit)fail('请选择20 MB以内PDF');const data=new Uint8Array(await input.arrayBuffer());if(new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')fail('不是PDF文件');const pdfjs=await import('/static/pdf/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';const task=pdfjs.getDocument({data,password:password||undefined,isEvalSupported:false,useWasm:false,cMapUrl:'/static/pdf/cmaps/',cMapPacked:true,standardFontDataUrl:'/static/pdf/standard_fonts/',iccsUrl:'/static/pdf/iccs/',enableXfa:false});task.onPassword=()=>{task.destroy();};try{return {doc:await task.promise,task}}catch(e){await task.destroy();throw e}}
async function render(page){const original=page.getViewport({scale:1}),scale=Math.min(1.5,Math.sqrt(maxPixels/(original.width*original.height)));const viewport=page.getViewport({scale});const c=makeCanvas(viewport.width,viewport.height),x=c.getContext('2d');await page.render({canvas:c,canvasContext:x,viewport,background:'#fff'}).promise;return {c,original}}
export async function processPdf(id,values){
 if(id==='images-to-pdf'){const files=Array.from(values[0]||[]);if(!files.length||files.length>20||files.reduce((n,f)=>n+f.size,0)>limit)fail('最多20张，总大小20 MB');const pages=[];for(const f of files){if(!['image/png','image/jpeg','image/webp'].includes(f.type))fail('仅支持 PNG/JPEG/WebP');const image=await createImageBitmap(f);try{const c=makeCanvas(image.width,image.height),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(image,0,0);const jpeg=await rgbJpeg(c);const scale=Math.min(1,1440/c.width,1440/c.height);pages.push({...jpeg,pageWidth:c.width*scale,pageHeight:c.height*scale});c.width=c.height=1}finally{image.close()}}return [file(jpegPdf(pages),'rhmath-images.pdf')]}
 const [input,range,password]=values;const {doc,task}=await openPdf(input,password);try{
 if(id==='pdf-info'){const m=await doc.getMetadata();return [file(new Blob([JSON.stringify({pages:doc.numPages,info:m.info},null,2)],{type:'application/json'}),'rhmath-pdf-info.json')]}
 const pages=selected(range||'',doc.numPages);if(pages.length>40)fail('最多40页');let total=0;const out=[],jpegPages=[];
 for(const n of pages){const page=await doc.getPage(n);try{
 if(id==='pdf-text'){const content=await page.getTextContent();out.push('--- 第 '+n+' 页 ---\n'+content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join(''));continue}
 const {c,original}=await render(page);total+=c.width*c.height;if(total>40000000)fail('总渲染像素超限，请减少页数');
 if(id==='pdf-to-images')out.push(file(await toBlob(c,'image/png'),'rhmath-page-'+n+'.png',true));
 else if(id==='pdf-raster')jpegPages.push({...await rgbJpeg(c),pageWidth:original.width,pageHeight:original.height});
 else fail('未知PDF工具');
 c.width=c.height=1;
 }finally{page.cleanup()}}
 if(id==='pdf-text')return [file(new Blob([out.join('\n\n')],{type:'text/plain;charset=utf-8'}),'rhmath-pdf-text.txt')];
 if(id==='pdf-raster')return [file(jpegPdf(jpegPages),'rhmath-raster.pdf')];
 return out;
 }finally{await task.destroy()}
}
