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
async function openPdf(input,password){if(!(input instanceof File)||!input.size||input.size>limit)fail('请选择20 MB以内PDF');const data=new Uint8Array(await input.arrayBuffer());if(new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')fail('不是PDF文件');const pdfjs=await import('/static/pdf/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';const task=pdfjs.getDocument({data,password:password||undefined,isEvalSupported:false,useWasm:false,cMapUrl:'/static/pdf/cmaps/',cMapPacked:true,standardFontDataUrl:'/static/pdf/standard_fonts/',iccsUrl:'/static/pdf/iccs/',enableXfa:false});task.onPassword=()=>{task.destroy();};try{return {doc:await task.promise,task,pdfjs}}catch(e){await task.destroy();throw e}}
async function render(page,requestedScale=1.5){const original=page.getViewport({scale:1}),scale=Math.min(requestedScale,Math.sqrt(maxPixels/(original.width*original.height)));const viewport=page.getViewport({scale});const c=makeCanvas(viewport.width,viewport.height),x=c.getContext('2d');await page.render({canvas:c,canvasContext:x,viewport,background:'#fff'}).promise;return {c,original}}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
async function dataUrl(c){const b=await toBlob(c,'image/png');return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('图片编码失败'));reader.readAsDataURL(b)})}
async function extractImages(page,n,out,budget,pdfjs){
 const ops=await page.getOperatorList(),seen=new Set();
 for(let i=0;i<ops.fnArray.length;i++){
  const fn=ops.fnArray[i],args=ops.argsArray[i];let obj;
  if(fn===pdfjs.OPS.paintImageXObject||fn===pdfjs.OPS.paintImageXObjectRepeat){
   const name=args[0];if(seen.has(name))continue;seen.add(name);
   const store=name.startsWith('g_')?page.commonObjs:page.objs;
   obj=store.has(name)?store.get(name):await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('读取PDF图像资源超时')),5000);store.get(name,v=>{clearTimeout(timer);resolve(v)})});
  }else if(fn===pdfjs.OPS.paintInlineImageXObject)obj=args[0];else continue;
  if(!obj?.width||!obj?.height)fail('PDF图像资源无法读取');
  const c=makeCanvas(obj.width,obj.height),x=c.getContext('2d');
  budget.pixels+=c.width*c.height;if(budget.pixels>40000000||out.length>=100)fail('提取资源超限');
  try{
   if(obj.bitmap)x.drawImage(obj.bitmap,0,0);
   else if(obj.data){const data=obj.data,w=c.width,h=c.height,img=x.createImageData(w,h),rgba=img.data;
    if(obj.kind===pdfjs.ImageKind.RGBA_32BPP&&data.length===w*h*4)rgba.set(data);
    else if(obj.kind===pdfjs.ImageKind.RGB_24BPP&&data.length===w*h*3){for(let j=0,k=0;j<rgba.length;j+=4,k+=3){rgba[j]=data[k];rgba[j+1]=data[k+1];rgba[j+2]=data[k+2];rgba[j+3]=255}}
    else if(obj.kind===pdfjs.ImageKind.GRAYSCALE_1BPP&&data.length===Math.ceil(w/8)*h){const row=Math.ceil(w/8);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,v=(data[y*row+(x>>3)]&(128>>(x%8)))?255:0;rgba[k]=rgba[k+1]=rgba[k+2]=v;rgba[k+3]=255}}
    else fail('暂不支持此嵌入图像编码');
    x.putImageData(img,0,0);
   }else fail('嵌入图像无可读取像素');
   const b=await toBlob(c,'image/png');budget.bytes+=b.size;if(budget.bytes>80*1024*1024)fail('提取输出超过80 MB');
   out.push(file(b,'rhmath-image-p'+n+'-'+(out.length+1)+'.png',true));
  }finally{c.width=c.height=1}
 }
}
export async function processPdf(id,values){
 if(id==='images-to-pdf'){const files=Array.from(values[0]||[]);if(!files.length||files.length>20||files.reduce((n,f)=>n+f.size,0)>limit)fail('最多20张，总大小20 MB');const pages=[];for(const f of files){if(!['image/png','image/jpeg','image/webp'].includes(f.type))fail('仅支持 PNG/JPEG/WebP');const image=await createImageBitmap(f);try{const c=makeCanvas(image.width,image.height),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(image,0,0);const jpeg=await rgbJpeg(c);const scale=Math.min(1,1440/c.width,1440/c.height);pages.push({...jpeg,pageWidth:c.width*scale,pageHeight:c.height*scale});c.width=c.height=1}finally{image.close()}}return [file(jpegPdf(pages),'rhmath-images.pdf')]}
 const [input,range,password,quality]=values;
 const compress=id==='pdf-compress',dpi=Number(range),q=Number(quality);
 if(compress&&(!String(range).trim()||!String(quality??'').trim()||!Number.isFinite(dpi)||dpi<36||dpi>150||!Number.isFinite(q)||q<.1||q>.9))fail('DPI范围36–150，JPEG质量0.1–0.9');
 const {doc,task,pdfjs}=await openPdf(input,password);try{
 if(id==='pdf-info'){const m=await doc.getMetadata();return [file(new Blob([JSON.stringify({pages:doc.numPages,info:m.info},null,2)],{type:'application/json'}),'rhmath-pdf-info.json')]}
 const pages=selected(compress?'':range||'',doc.numPages);
 const target={'pdf-docx':'docx','pdf-xlsx':'xlsx','pdf-pptx':'pptx'}[id];
 if(target){
  if(pages.length>40)fail('最多40页');
  const extracted=[];let budget=0;
  for(const n of pages){const page=await doc.getPage(n);try{
   const content=await page.getTextContent(),lines=[];let line='';
   for(const item of content.items){if(typeof item.str!=='string')continue;budget+=item.str.length+1;if(budget>40000)fail('文字总量超限，请减少页数');line+=item.str;if(item.hasEOL){lines.push(line);line=''}else line+=' '}
   if(line.trim())lines.push(line);extracted.push({page:n,lines});
  }finally{page.cleanup()}}
  const {pdfOffice}=await import('/toolbox/office.mjs');return [pdfOffice(target,extracted)];
 }if(pages.length>40)fail('最多40页');let total=0;const out=[],jpegPages=[],longPages=[],htmlPages=[],budget={pixels:0,bytes:0};
 for(const n of pages){const page=await doc.getPage(n);try{
 if(id==='pdf-extract-images'){await extractImages(page,n,out,budget,pdfjs);continue}
 if(id==='pdf-text'){const content=await page.getTextContent();out.push('--- 第 '+n+' 页 ---\n'+content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join(''));continue}
 const {c,original}=await render(page,compress?dpi/72:1.5);total+=c.width*c.height;if(total>40000000)fail('总渲染像素超限，请减少页数');
 if(id==='pdf-to-images')out.push(file(await toBlob(c,'image/png'),'rhmath-page-'+n+'.png',true));
 else if(id==='pdf-long-image'){longPages.push(c);continue}
 else if(id==='pdf-html'){const url=await dataUrl(c),content=await page.getTextContent(),caption=content.items.map(x=>x.str||'').join(' ');budget.bytes+=url.length+caption.length;if(budget.bytes>60*1024*1024)fail('HTML输出超过60 MB');htmlPages.push('<section><h2>第 '+n+' 页</h2><img alt="'+esc(caption.slice(0,1000))+'" src="'+url+'"><details><summary>提取文本（非OCR）</summary><pre>'+esc(caption)+'</pre></details></section>')}

 else if(id==='pdf-raster')jpegPages.push({...await rgbJpeg(c),pageWidth:original.width,pageHeight:original.height});
 else if(compress){const b=await toBlob(c,'image/jpeg',q);jpegPages.push({bytes:new Uint8Array(await b.arrayBuffer()),width:c.width,height:c.height,pageWidth:original.width,pageHeight:original.height})}
 else fail('未知PDF工具');
 c.width=c.height=1;
 }finally{page.cleanup()}}
 if(id==='pdf-text')return [file(new Blob([out.join('\n\n')],{type:'text/plain;charset=utf-8'}),'rhmath-pdf-text.txt')];
 if(id==='pdf-raster')return [file(jpegPdf(jpegPages),'rhmath-raster.pdf')];
 if(compress){const blob=jpegPdf(jpegPages);if(blob.size>=input.size)fail('当前参数无法缩小文件，请尝试降低 DPI 或质量；未输出更大的文件');return [file(blob,'rhmath-compressed-raster.pdf')]}
 if(id==='pdf-long-image'){
  const w=Math.max(...longPages.map(c=>c.width)),h=longPages.reduce((sum,c)=>sum+c.height,0);
  if(h>16384)fail('长图高度超过16384像素，请减少页数');const c=makeCanvas(w,h),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);let y=0;for(const page of longPages){x.drawImage(page,Math.floor((w-page.width)/2),y);y+=page.height;page.width=page.height=1}return [file(await toBlob(c,'image/png'),'rhmath-long.png',true)];
 }
 if(id==='pdf-html'){const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \u0027none\u0027; img-src data:; style-src \u0027unsafe-inline\u0027"><title>PDF 页面 HTML</title><style>body{max-width:1000px;margin:auto;font:16px system-ui;padding:12px}img{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere}section{margin:20px 0}</style><h1>PDF 页面 HTML（图像保版式）</h1>'+htmlPages.join('')+'</html>';return [file(new Blob([html],{type:'text/html;charset=utf-8'}),'rhmath-pdf.html')]}
 if(id==='pdf-extract-images'&&!out.length)fail('未发现支持的嵌入图像（不含矢量或蒙版）');

 return out;
 }finally{await task.destroy()}
}

export function findPdfText(text,query,caseMode='ignore',maxMatches=200){
 if(typeof text!=='string'||text.length>200000||typeof query!=='string'||query.trim().length<2||query.length>120||!['ignore','exact'].includes(caseMode)||!Number.isInteger(maxMatches)||maxMatches<1||maxMatches>200)fail('搜索参数无效或超限');
 const norm=s=>{const v=s.normalize('NFKC').replace(/\s+/gu,' ');return caseMode==='ignore'?v.toLowerCase():v};
 const needle=norm(query.trim()),hay=norm(text);
 if(!needle.trim()||needle.length<2||needle.length>240||hay.length>400000)fail('规范化文本超限');
 let p=0,count=0;const snippets=[];
 while((p=hay.indexOf(needle,p))!==-1){count++;if(snippets.length<maxMatches)snippets.push({offset:p,context:hay.slice(Math.max(0,p-45),Math.min(hay.length,p+needle.length+45))});p+=needle.length}
 return {count,snippets};
}
export async function searchLocalPdfs(files,query,caseMode,{signal,progress=()=>{}}={}){
 if(!Array.isArray(files)||files.length<1||files.length>5||files.some(f=>!(f instanceof File)||!f.size||f.size>limit)||files.reduce((n,f)=>n+f.size,0)>40*1024*1024)fail('选择1–5份PDF，总大小最多40 MiB，单份20 MiB');
 findPdfText('',query,caseMode);
 const results=[];let totalPages=0,totalChars=0,totalHits=0,shown=0;
 for(const [idx,f] of files.entries()){
  signal?.throwIfAborted();progress('正在读取第 '+(idx+1)+' / '+files.length+' 份PDF');
  const {doc,task}=await openPdf(f,'');
  const abort=()=>{void task.destroy().catch(()=>{})};
  signal?.addEventListener('abort',abort,{once:true});
  try{
   signal?.throwIfAborted();if(totalPages+doc.numPages>80)fail('总页数超过80页，请减少文件或拆分PDF');
   const matches=[],emptyPages=[];
   for(let n=1;n<=doc.numPages;n++){
    signal?.throwIfAborted();const page=await doc.getPage(n);
    try{
     const content=await page.getTextContent();signal?.throwIfAborted();
     let s='';for(const item of content.items){if(typeof item.str!=='string')continue;s+=item.str+(item.hasEOL?'\n':' ');if(s.length>200000)fail('单页文本超限')}
     totalChars+=s.length;if(totalChars>2000000)fail('全部文件文字超过200万字符');
     if(!s.trim())emptyPages.push(n);
     const result=findPdfText(s,query,caseMode,Math.max(1,200-shown));
     if(result.count){const snippets=result.snippets.slice(0,Math.max(0,200-shown));shown+=snippets.length;totalHits+=result.count;matches.push({page:n,count:result.count,snippets})}
     totalPages++;progress('已搜索 '+totalPages+' 页，找到 '+totalHits+' 处匹配');
    }finally{page.cleanup()}
   }
   results.push({file:f.name,pages:doc.numPages,emptyTextPages:emptyPages,matches});
  }finally{signal?.removeEventListener('abort',abort);await task.destroy().catch(()=>{})}
 }
 return JSON.stringify({query,caseMode,files:results,pagesSearched:totalPages,totalHits,snippetsShown:shown,scope:'只搜索用户选定PDF中的可提取文字，非互联网搜索；无OCR、跨页匹配或加密文档支持。上下文经过NFKC及空白规范化，忽略大小写模式会转小写，偏移不对应原文件字节；最多200段上下文。无文字页不代表无内容。'},null,2);
}
