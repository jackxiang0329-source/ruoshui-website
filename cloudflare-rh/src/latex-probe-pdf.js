// Only called for fixed public smoke-test PDFs; never the private active project.
export async function extractProbePdfText(bytes,signal){
 signal.throwIfAborted();
 const pdfjs=await import('/static/pdf/pdf.mjs');
 signal.throwIfAborted();
 pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';
 const assets=new URL('/static/pdf/',location.origin);
 const data=bytes instanceof Uint8Array?bytes.slice():new Uint8Array(bytes.slice(0));
 const task=pdfjs.getDocument({data,cMapUrl:new URL('cmaps/',assets).href,iccUrl:new URL('iccs/',assets).href,standardFontDataUrl:new URL('standard_fonts/',assets).href,wasmUrl:new URL('wasm/',assets).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
 let destruction=null;
 const destroy=()=>{if(!destruction)destruction=task.destroy().catch(()=>{});return destruction};
 const abort=()=>{void destroy()};
 signal.addEventListener('abort',abort,{once:true});
 try{
  signal.throwIfAborted();const doc=await task.promise;signal.throwIfAborted();
  if(doc.numPages<1||doc.numPages>4)throw Error('固定样例页数异常');
  const text=[];
  for(let n=1;n<=doc.numPages;n++){
   signal.throwIfAborted();const page=await doc.getPage(n);
   try{const content=await page.getTextContent();signal.throwIfAborted();for(const item of content.items)if(typeof item.str==='string')text.push(item.str)}
   finally{page.cleanup()}
  }
  return text.join(' ');
 }finally{signal.removeEventListener('abort',abort);await destroy()}
}
