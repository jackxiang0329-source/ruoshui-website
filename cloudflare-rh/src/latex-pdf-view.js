// Canvas preview of a real compiled PDF, with local assets and one page rendered at a time.
import {validPage} from './latex-diagnose.js';
export function createPdfView({root,canvas,prev,next,pageInfo,pageInput,pageButton,zoom,message}){
 let generation=0,renderGeneration=0,loading=null,doc=null,task=null,page=1,scale=1;
 function controls(){
  prev.disabled=!doc||page<=1;next.disabled=!doc||page>=doc.numPages;zoom.disabled=!doc;
  pageInfo.textContent=doc?page+' / '+doc.numPages:'—';pageInput.disabled=!doc;pageButton.disabled=!doc;pageInput.value=doc?String(page):'';pageInput.max=doc?String(doc.numPages):'1';
 }
 function cancelRender(){try{task?.cancel()}catch{}task=null}
 function close(){
  generation++;renderGeneration++;cancelRender();
  const old=loading;loading=null;doc=null;page=1;scale=1;zoom.value='1';
  root.hidden=true;canvas.replaceChildren();controls();message.textContent='';
  if(old)void old.destroy().catch(()=>{});
 }
 async function render(){
  if(!doc)return;
  const g=generation,r=++renderGeneration,current=doc,n=page;cancelRender();controls();
  message.textContent='正在渲染第 '+n+' 页…';
  let p,localTask;
  try{
   p=await current.getPage(n);if(g!==generation||r!==renderGeneration)return;
   const native=p.getViewport({scale:1});
   const width=Math.max(240,Math.min(1200,canvas.clientWidth||root.clientWidth||800));
   const pixelScale=Math.min(2.5,width*scale*Math.min(devicePixelRatio||1,2)/native.width,2400/Math.max(native.width,native.height));
   const viewport=p.getViewport({scale:pixelScale}),sheet=document.createElement('canvas');
   sheet.width=Math.max(1,Math.ceil(viewport.width));sheet.height=Math.max(1,Math.ceil(viewport.height));sheet.style.width=Math.round(width*scale)+'px';sheet.style.maxWidth=scale===1?'100%':'none';sheet.style.height='auto';sheet.setAttribute('aria-label','PDF 第 '+n+' 页');
   task=localTask=p.render({canvas:sheet,viewport,background:'#fff'});
   await localTask.promise;if(g!==generation||r!==renderGeneration)return;
   canvas.replaceChildren(sheet);message.textContent='';
  }catch(e){if(g===generation&&r===renderGeneration)message.textContent='页面渲染失败，请尝试其他缩放或下载 PDF：'+(e?.message||String(e))}
  finally{if(task===localTask)task=null;try{p?.cleanup()}catch{}}
 }
 async function open(file){
  close();const g=generation;root.hidden=false;controls();message.textContent='正在读取本机 PDF…';
  try{
   const [pdfjs,bytes]=await Promise.all([import('/static/pdf/pdf.mjs'),file.arrayBuffer()]);if(g!==generation)return;
   pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';
   const assets=new URL('/static/pdf/',location.origin);
   const current=pdfjs.getDocument({data:bytes,cMapUrl:new URL('cmaps/',assets).href,iccUrl:new URL('iccs/',assets).href,standardFontDataUrl:new URL('standard_fonts/',assets).href,wasmUrl:new URL('wasm/',assets).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
   loading=current;const opened=await current.promise;if(g!==generation)return;
   doc=opened;controls();await render();
  }catch(e){if(g===generation){message.textContent='内置预览不可用，可下载或打开 PDF：'+(e?.message||String(e));controls()}}
 }
 prev.onclick=()=>{if(doc&&page>1){page--;void render()}};
 next.onclick=()=>{if(doc&&page<doc.numPages){page++;void render()}};
 zoom.onchange=()=>{scale=Number(zoom.value)||1;void render()};
 function go(){if(!doc)return;const n=validPage(pageInput.value,doc.numPages);if(n===null){message.textContent='请输入 1—'+doc.numPages+' 之间的有效页码。';return}page=n;void render()}
 pageButton.onclick=go;pageInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
 controls();
 return {open,close};
}
