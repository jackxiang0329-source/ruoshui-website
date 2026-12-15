// Optional local canvas for genuine point-record-based SyncTeX navigation.
import {decodeSync,parseBusyTexSync,createSyncIndex,nextForwardHit} from './synctex.mjs';
import {standardPage,previewGeometry,previewPage} from './busytex-contract.mjs';
import {bindPdfNavigation} from './pdf-navigation.mjs';
import {restoreCompilePaths} from './project-import.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
export function bindSyncView({root,canvas,info,prev,next,forward,pageInput,pageGo,zoom,pointInfo,navigationControls,onSource,currentSource,onPreviewFailure=()=>{}}){
 let generation=0,renderSeq=0,loading=null,doc=null,rendering=null,points=[],index=null,match=null,page=1,marker=null,zoomLevel=1,forwardSelection=null,forwardCursor=null;
 function resetForward(){forwardSelection=null;forwardCursor=null;marker=null;match=null;}
 const navigation=bindPdfNavigation({...navigationControls,go:n=>{if(doc&&previewPage(n,doc.numPages)!==null){page=n;resetForward();void draw()}}});
 function buttons(){prev.disabled=!doc||page<=1;next.disabled=!doc||page>=doc.numPages;forward.disabled=!doc||!points.length;pageInput.disabled=!doc;pageGo.disabled=!doc;zoom.disabled=!doc;pageInput.value=doc?String(page):'';pageInput.max=doc?String(doc.numPages):'1'}
 function clear(){navigation.reset();generation++;renderSeq++;try{rendering?.cancel()}catch{}rendering=null;const old=loading;loading=null;doc=null;points=[];index=null;resetForward();page=1;zoomLevel=1;zoom.value='1';pointInfo.textContent='';canvas.replaceChildren();root.hidden=true;info.textContent='';buttons();if(old)void old.destroy().catch(()=>{})}
 async function draw(){
  if(!doc)return;const g=generation,r=++renderSeq,current=doc,n=page;try{rendering?.cancel()}catch{}buttons();info.textContent='正在渲染第 '+n+' / '+current.numPages+' 页…';
  let pdfPage,localTask;
  try{
   pdfPage=await current.getPage(n);if(g!==generation||r!==renderSeq)return;
   const initial=pdfPage.getViewport({scale:1}),geometry=previewGeometry(initial.width,initial.height,canvas.clientWidth||700,zoomLevel,devicePixelRatio||1),scale=geometry.scale,viewport=pdfPage.getViewport({scale}),sheet=document.createElement('canvas');
   sheet.width=Math.max(1,Math.floor(viewport.width));sheet.height=Math.max(1,Math.floor(viewport.height));sheet.style.width=Math.round(geometry.cssWidth)+'px';sheet.style.maxWidth=zoomLevel<=1?'100%':'none';sheet.style.height='auto';sheet.setAttribute('aria-label','PDF 第 '+n+' 页');
   const task=pdfPage.render({canvas:sheet,viewport,background:'#fff'});rendering=localTask=task;await task.promise;if(g!==generation||r!==renderSeq)return;
   // Only standard unrotated, zero-origin pages have this coordinate mapping.
   const supported=standardPage(pdfPage)&&points.length>0;
   if(supported&&marker?.page===n){const ctx=sheet.getContext('2d');ctx.strokeStyle='#d12626';ctx.lineWidth=2;ctx.beginPath();ctx.arc(marker.x*scale,marker.y*scale,8,0,2*Math.PI);ctx.stroke()}
   sheet.ondblclick=e=>{if(!supported||g!==generation||r!==renderSeq)return;const rect=sheet.getBoundingClientRect();if(!rect.width||!rect.height)return;const x=(e.clientX-rect.left)*sheet.width/rect.width/scale,y=(e.clientY-rect.top)*sheet.height/rect.height/scale;const p=index?.reverse(n,x,y);if(!p){info.textContent='附近没有可识别的源码点，请尝试双击文字基线附近。';return}onSource(p);info.textContent='近似定位：'+p.path+':'+p.line+' · PDF 第 '+n+' 页'};
   canvas.replaceChildren(sheet);info.textContent='PDF 预览：第 '+n+' / '+current.numPages+' 页';if(marker?.page===n&&supported)info.textContent+=' · 已定位 '+marker.path+':'+marker.line+(match?.total>1?'（命中 '+match.ordinal+'/'+match.total+'；再次点击源码定位查看下一页）':'');if(points.length&&!supported)info.textContent+='（此页非标准坐标，定位已关闭）';
  }catch(e){if(g===generation&&r===renderSeq){info.textContent='定位预览失败：'+e.message;onPreviewFailure();}}finally{if(rendering===localTask)rendering=null;try{pdfPage?.cleanup()}catch{}}
 }
 async function open(pdf,sync,plan,engine){
  clear();const g=generation;root.hidden=false;info.textContent='正在读取真实 PDF…';
  try{
   const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');if(g!==generation)return;pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
   const base=new URL('./pdf-assets/',location.href);loading=pdfjs.getDocument({data:pdf.slice(),cMapUrl:new URL('cmaps/',base).href,iccUrl:new URL('iccs/',base).href,standardFontDataUrl:new URL('standard_fonts/',base).href,wasmUrl:new URL('wasm/',base).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
   const opened=await loading.promise;if(g!==generation)return;doc=opened;navigation.attach(opened);buttons();await draw();
   if(g!==generation)return;
   if(!sync){pointInfo.textContent='未返回 SyncTeX；分页、缩放及下载不受影响。';return}
   try{const text=await decodeSync(sync);if(g!==generation)return;points=restoreCompilePaths(parseBusyTexSync(text,plan,engine),plan).filter(p=>p.page<=doc.numPages);if(!points.length)throw Error('没有匹配 PDF 页码的定位记录。');index=createSyncIndex(points);pointInfo.textContent='已解析 SyncTeX 定位记录（近似点定位）。';buttons();await draw()}
   catch(e){if(g===generation){points=[];index=null;match=null;buttons();pointInfo.textContent='SyncTeX 定位不可用：'+e.message+'；PDF 预览及原文件下载不受影响。'}}
  }catch(e){if(g===generation){info.textContent='PDF 内置预览不可用：'+e.message+'；已提供浏览器原生预览及下载。';onPreviewFailure();doc=null;const failed=loading;loading=null;if(failed)void failed.destroy().catch(()=>{});buttons()}}
 }

 prev.onclick=()=>{if(doc&&page>1){resetForward();page--;void draw()}};
 next.onclick=()=>{if(doc&&page<doc.numPages){resetForward();page++;void draw()}};
 function go(){if(!doc)return;const n=previewPage(pageInput.value,doc.numPages);if(n===null){info.textContent='请输入有效页码：1—'+doc.numPages;return}page=n;resetForward();void draw()}
 pageGo.onclick=go;pageInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
 zoom.onchange=()=>{zoomLevel=Number(zoom.value)||1;void draw()};
 // Capture the editor selection before a pointer click moves focus to the button.
 forward.addEventListener('pointerdown',event=>{forwardSelection=event.isPrimary&&event.button===0?currentSource():null});
 forward.addEventListener('pointercancel',()=>{forwardSelection=null});
 forward.onclick=event=>{
  const source=event.detail>0&&forwardSelection?forwardSelection:currentSource();forwardSelection=null;
  if(!doc||!points.length)return;
  const {path,line}=source,hit=nextForwardHit(index,path,line,forwardCursor,doc.numPages);
  if(!hit){resetForward();pointInfo.textContent='当前源码行没有匹配的 SyncTeX 点，请选择实际排版的正文行。';void draw();return}
  forwardCursor={path,line,page:hit.point.page};
  pointInfo.textContent='已解析 SyncTeX 定位记录（近似点定位）。当前查询：'+path+':'+line+' · 命中 '+hit.ordinal+'/'+hit.total;
  match=hit;page=hit.point.page;marker=hit.point;void draw()
 };
 buttons();return {clear,open};
}
