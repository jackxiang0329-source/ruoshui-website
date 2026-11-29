import {forwardPoint,reversePoint} from '../latex-workbench/quick/synctex.mjs';
import {standardPage,previewGeometry} from '../latex-workbench/quick/busytex-contract.mjs';
// Canvas preview of a real compiled PDF, with local assets and one page rendered at a time.
import {validPage} from './latex-diagnose.js';
export function createPdfView({root,canvas,prev,next,pageInfo,pageInput,pageButton,zoom,message,syncInfo,onSource}){
 let generation=0,renderGeneration=0,loading=null,doc=null,task=null,page=1,scale=1,points=[],marker=null;
 function controls(){
  prev.disabled=!doc||page<=1;next.disabled=!doc||page>=doc.numPages;zoom.disabled=!doc;
  pageInfo.textContent=doc?page+' / '+doc.numPages:'—';pageInput.disabled=!doc;pageButton.disabled=!doc;pageInput.value=doc?String(page):'';pageInput.max=doc?String(doc.numPages):'1';
 }
 function cancelRender(){try{task?.cancel()}catch{}task=null}
 function close(){
  generation++;renderGeneration++;cancelRender();
  const old=loading;loading=null;doc=null;page=1;scale=1;points=[];marker=null;zoom.value='1';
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
   const geometry=previewGeometry(native.width,native.height,canvas.clientWidth||root.clientWidth||800,scale,devicePixelRatio||1),pixelScale=geometry.scale;
   const viewport=p.getViewport({scale:pixelScale}),sheet=document.createElement('canvas');
   sheet.width=Math.max(1,Math.ceil(viewport.width));sheet.height=Math.max(1,Math.ceil(viewport.height));sheet.style.width=Math.round(geometry.cssWidth)+'px';sheet.style.maxWidth=scale===1?'100%':'none';sheet.style.height='auto';sheet.setAttribute('aria-label','PDF 第 '+n+' 页');
   task=localTask=p.render({canvas:sheet,viewport,background:'#fff'});
   await localTask.promise;if(g!==generation||r!==renderGeneration)return;
   const supported=standardPage(p)&&points.length>0;
   if(supported&&marker?.page===n){const ctx=sheet.getContext('2d');ctx.strokeStyle='#d12626';ctx.lineWidth=2;ctx.beginPath();ctx.arc(marker.x*pixelScale,marker.y*pixelScale,8,0,2*Math.PI);ctx.stroke()}
   sheet.ondblclick=e=>{if(!supported||g!==generation||r!==renderGeneration)return;const rect=sheet.getBoundingClientRect();if(!rect.width||!rect.height)return;const hit=reversePoint(points,n,(e.clientX-rect.left)*native.width/rect.width,(e.clientY-rect.top)*native.height/rect.height);if(hit)onSource(hit);else syncInfo.textContent='附近没有可识别的源码点，请尝试双击文字基线。'};
   canvas.replaceChildren(sheet);message.textContent='';
   if(marker?.page===n)syncInfo.textContent=supported?'已定位 '+marker.path+':'+marker.line+' · 第 '+n+' 页':'该页坐标格式不支持定位。';
  }catch(e){if(g===generation&&r===renderGeneration)message.textContent='页面渲染失败，请尝试其他缩放或下载 PDF：'+(e?.message||String(e))}
  finally{if(task===localTask)task=null;try{p?.cleanup()}catch{}}
 }
 async function open(file,locations=[]){
  close();points=locations;const g=generation;root.hidden=false;controls();message.textContent='正在读取本机 PDF…';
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
 function forward(path,line){
  if(!doc){syncInfo.textContent='请等待内置 PDF 预览加载完成。';return}
  const hit=forwardPoint(points,path,line);
  if(!hit||hit.page>doc.numPages){syncInfo.textContent='当前行没有可识别的 SyncTeX 点。';return}
  marker=hit;page=hit.page;void render();
 }
 return {open,close,forward};
}
