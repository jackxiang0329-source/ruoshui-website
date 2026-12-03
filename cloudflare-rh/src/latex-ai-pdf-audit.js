// Local PDF structural audit; no provider call, no visual or mathematical correctness claim.
import {aiPdfSummary} from './latex-ai-project.js';
// Compare only ordered extractable non-whitespace characters; no OCR or semantic proof.
// Bound memory, reject partial/empty/replacement-character extraction, and retain no raw text.
export function createPdfTextFingerprint({digest=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b))}={}){
 const chunks=[];let size=0,invalid=false,pages=0,closed=false;
 return {add(text){
  if(closed)throw Error('文本指纹已结束。');
  pages++;
  if(invalid)return;
  if(typeof text!=='string'||text.includes('\uFFFD')||text.length>2000000-size){invalid=true;chunks.length=0;return}
  size+=text.length;
  const normalized=text.replace(/\s/gu,'');
  if(!normalized){invalid=true;chunks.length=0;return}
  chunks.push(normalized);
 },async finish(totalPages){
  if(closed)throw Error('文本指纹已结束。');
  closed=true;
  if(invalid||!Number.isSafeInteger(totalPages)||totalPages<1||pages!==totalPages||!chunks.length){chunks.length=0;return null}
  const joined=chunks.join('');chunks.length=0;
  const hash=await digest(new TextEncoder().encode(joined));
  if(!(hash instanceof Uint8Array)||hash.length!==32)return null;
  return {algorithm:'sha256-pdf-text-nonwhitespace-v1',sha256:Array.from(hash,b=>b.toString(16).padStart(2,'0')).join(''),characters:joined.length,pages};
 }};
}
export async function auditAiPdf(file,{signal,warnings=[],maxPages=60}){
 signal.throwIfAborted();
 if(!file||file.size>30*1024*1024)throw Error('PDF 超过本机 30 MiB 自动检查限制。');
 if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>60)throw Error('PDF 检查页数限制无效。');
 const pdfjs=await import('/static/pdf/pdf.mjs');signal.throwIfAborted();
 pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';
 const assets=new URL('/static/pdf/',location.origin),data=await file.arrayBuffer();signal.throwIfAborted();
 const task=pdfjs.getDocument({data,cMapUrl:new URL('cmaps/',assets).href,iccUrl:new URL('iccs/',assets).href,standardFontDataUrl:new URL('standard_fonts/',assets).href,wasmUrl:new URL('wasm/',assets).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
 let destruction=null;const destroy=()=>destruction??=task.destroy().catch(()=>{});const abort=()=>void destroy();
 signal.addEventListener('abort',abort,{once:true});
 try{
  const doc=await task.promise;signal.throwIfAborted();
  const checkedPages=Math.min(doc.numPages,maxPages),textlessPages=[],replacementPages=[],geometryPages=[];
  let first=null;const fingerprint=createPdfTextFingerprint();
  for(let n=1;n<=checkedPages;n++){
   signal.throwIfAborted();
   const page=await doc.getPage(n);
   try{
    const viewport=page.getViewport({scale:1});
    if(!Number.isFinite(viewport.width)||!Number.isFinite(viewport.height)||viewport.width<=0||viewport.height<=0)throw Error('PDF 第 '+n+' 页页幅无效。');
    if(!first)first=viewport;
    else if(Math.abs(viewport.width-first.width)>2||Math.abs(viewport.height-first.height)>2)geometryPages.push(n);
    const content=await page.getTextContent();signal.throwIfAborted();
    const text=content.items.map(x=>typeof x.str==='string'?x.str:'').join('');
    fingerprint.add(text);
    if(!text.trim())textlessPages.push(n);
    if(text.includes('\uFFFD'))replacementPages.push(n);
   }finally{page.cleanup()}
  }
  const summary=aiPdfSummary({totalPages:doc.numPages,checkedPages,textlessPages,replacementPages,geometryPages,warnings});
  let textFingerprint=null;try{textFingerprint=await fingerprint.finish(doc.numPages)}catch{}
  signal.throwIfAborted();return {...summary,textFingerprint};
 }finally{signal.removeEventListener('abort',abort);await destroy()}
}

// Evenly spaced bounded review sample, including both ends; never claims uninspected pages.
export function visualReviewPages(total,limit=6){
 if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(limit)||limit<2||limit>8)throw Error('视觉抽查页数无效。');
 const count=Math.min(total,limit);
 return count===1?[1]:Array.from({length:count},(_,i)=>1+Math.round(i*(total-1)/(count-1)));
}
export function parseVisualReview(raw,pages){
 if(typeof raw!=='string'||raw.length>24000)throw Error('视觉报告格式或长度无效。');
 let v;try{v=JSON.parse(raw.trim())}catch{throw Error('模型未返回完整 JSON 视觉报告。')}
 if(!v||!Array.isArray(v.pages)||v.pages.length!==pages.length)throw Error('视觉报告未覆盖所发送的全部抽查页。');
 const seen=new Set(),rows=[];
 for(const row of v.pages){
  if(!row||!Number.isSafeInteger(row.page)||!pages.includes(row.page)||seen.has(row.page)||!['ok','review','uncertain'].includes(row.status)||typeof row.note!=='string'||row.note.length>1000||!row.note.trim())throw Error('视觉报告页码或内容无效。');
  seen.add(row.page);rows.push({page:row.page,status:row.status,note:row.note});
 }
 return rows.sort((a,b)=>a.page-b.page);
}
export const VISUAL_REVIEW_PROMPT='你是出版版面视觉审核员。仅依据传入的实际PDF页面图像，检查公式截断、文字溢出、缺字、版面密度、标题层级、表格与图像错位、明显异常留白。不能确认则标为uncertain，不判断数学证明正确性，不假装检查未传入的页面。只输出JSON {"pages":[{"page":1,"status":"ok|review|uncertain","note":"具体观察与建议"}]}，每个传入页码恰好一项，不要Markdown围栏。ok仅表示在该页图像分辨率下未观察到明显排版异常。';

export async function renderVisualReview(file,{signal,limit=6}){
 signal.throwIfAborted();
 if(!file||file.size>30*1024*1024)throw Error('PDF 超过30 MiB视觉抽查上限。');
 const pdfjs=await import('/static/pdf/pdf.mjs');signal.throwIfAborted();pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';
 const base=new URL('/static/pdf/',location.origin),data=await file.arrayBuffer();signal.throwIfAborted();
 const task=pdfjs.getDocument({data,cMapUrl:new URL('cmaps/',base).href,iccUrl:new URL('iccs/',base).href,standardFontDataUrl:new URL('standard_fonts/',base).href,wasmUrl:new URL('wasm/',base).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
 let destroying=null;const destroy=()=>destroying??=task.destroy().catch(()=>{}),cancel=()=>void destroy();
 signal.addEventListener('abort',cancel,{once:true});
 try{
  const doc=await task.promise;signal.throwIfAborted();
  const pages=visualReviewPages(doc.numPages,limit),images=[];let size=0;
  for(const n of pages){
   signal.throwIfAborted();const page=await doc.getPage(n);
   try{
    const native=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(1600/Math.max(native.width,native.height),3)});
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
    const job=page.render({canvas,viewport,background:'#fff'}),stop=()=>job.cancel();signal.addEventListener('abort',stop,{once:true});
    try{
     await job.promise;signal.throwIfAborted();
     const url=canvas.toDataURL('image/jpeg',.85);size+=url.length;
     if(!url.startsWith('data:image/jpeg;base64,')||size>6*1024*1024)throw Error('视觉抽查图像超过6 MiB。');
     images.push({label:'PDF 第 '+n+' 页',url});
    }finally{signal.removeEventListener('abort',stop);canvas.width=canvas.height=0}
   }finally{page.cleanup()}
  }
  return {totalPages:doc.numPages,pages,images};
 }finally{signal.removeEventListener('abort',cancel);await destroy()}
}
