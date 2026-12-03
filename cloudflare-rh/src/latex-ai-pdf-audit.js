// Local PDF structural audit; no provider call, no visual or mathematical correctness claim.
import {aiPdfSummary} from './latex-ai-project.js';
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
  let first=null;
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
    if(!text.trim())textlessPages.push(n);
    if(text.includes('\uFFFD'))replacementPages.push(n);
   }finally{page.cleanup()}
  }
  return aiPdfSummary({totalPages:doc.numPages,checkedPages,textlessPages,replacementPages,geometryPages,warnings});
 }finally{signal.removeEventListener('abort',abort);await destroy()}
}
