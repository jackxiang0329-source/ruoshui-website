import {createSyncIndex,nextForwardHit} from '../latex-workbench/quick/synctex.mjs';
import {standardPage,previewGeometry} from '../latex-workbench/quick/busytex-contract.mjs';
// Canvas preview of a real compiled PDF, with local assets and one page rendered at a time.
import {validPage} from './latex-diagnose.js';
import {bindPdfNavigation} from '../latex-workbench/quick/pdf-navigation.mjs';
import {pointOnPage} from './latex-preview-navigation.js';
export function createPdfView({root,canvas,prev,next,pageInfo,pageInput,pageButton,zoom,message,syncInfo,onSource,onReverse,navigationControls}){
 let generation=0,renderGeneration=0,loading=null,doc=null,task=null,page=1,scale=1,syncIndex=null,marker=null,pending=null,match=null;
 const navigation=navigationControls?bindPdfNavigation({...navigationControls,go:n=>navigate(n)}):{reset(){},attach(){},invalidateJump(){}};
 function navigate(n){if(!doc||validPage(n,doc.numPages)===null)return;navigation.invalidateJump();pending=null;marker=null;match=null;page=n;void render()}
 function controls(){
  prev.disabled=!doc||page<=1;next.disabled=!doc||page>=doc.numPages;zoom.disabled=!doc;
  pageInfo.textContent=doc?page+' / '+doc.numPages:'—';pageInput.disabled=!doc;pageButton.disabled=!doc;pageInput.value=doc?String(page):'';pageInput.max=doc?String(doc.numPages):'1';
 }
 function cancelRender(){try{task?.cancel()}catch{}task=null}
 function close(){
  navigation.reset();pending=null;generation++;renderGeneration++;cancelRender();
  const old=loading;loading=null;doc=null;page=1;scale=1;syncIndex=null;marker=null;match=null;zoom.value='1';
  root.hidden=true;canvas.replaceChildren();controls();message.textContent='';
  if(old)void old.destroy().catch(()=>{});
 }
 async function render(){
  if(!doc)return;
  const g=generation,r=++renderGeneration,current=doc,n=page;cancelRender();controls();
  canvas.replaceChildren();message.textContent='正在渲染第 '+n+' 页…';
  let p,localTask;
  try{
   p=await current.getPage(n);if(g!==generation||r!==renderGeneration)return;
   const native=p.getViewport({scale:1});
   const geometry=previewGeometry(native.width,native.height,canvas.clientWidth||root.clientWidth||800,scale,devicePixelRatio||1),pixelScale=geometry.scale;
   const viewport=p.getViewport({scale:pixelScale}),sheet=document.createElement('canvas');
   sheet.width=Math.max(1,Math.ceil(viewport.width));sheet.height=Math.max(1,Math.ceil(viewport.height));sheet.style.width=Math.round(geometry.cssWidth)+'px';sheet.style.maxWidth=scale===1?'100%':'none';sheet.style.height='auto';sheet.setAttribute('aria-label','PDF 第 '+n+' 页');
   task=localTask=p.render({canvas:sheet,viewport,background:'#fff'});
   await localTask.promise;if(g!==generation||r!==renderGeneration)return;
   const standard=standardPage(p),supported=standard&&!!syncIndex?.size;
   const marked=standard&&marker?.page===n&&pointOnPage(marker,native.width,native.height);
   if(marked){const ctx=sheet.getContext('2d');ctx.strokeStyle='#d12626';ctx.lineWidth=2;ctx.beginPath();ctx.arc(marker.x*pixelScale,marker.y*pixelScale,8,0,2*Math.PI);ctx.stroke()}
   sheet.ondblclick=e=>{if(!standard||g!==generation||r!==renderGeneration)return;const rect=sheet.getBoundingClientRect();if(!rect.width||!rect.height)return;const x=(e.clientX-rect.left)*native.width/rect.width,y=(e.clientY-rect.top)*native.height/rect.height;if(onReverse?.({page:n,x,y,pages:current.numPages},()=>g===generation&&r===renderGeneration))return;if(!supported)return;const hit=syncIndex.reverse(n,x,y);if(hit&&pointOnPage(hit,native.width,native.height))onSource(hit);else syncInfo.textContent='附近没有可识别的源码点，请尝试双击文字基线。'};
   canvas.replaceChildren(sheet);message.textContent='';
   if(marker?.page===n)syncInfo.textContent=marked?(marker.native?'原生 SyncTeX 命中（可能为邻近行） ':'已定位 ')+marker.path+':'+marker.line+' · 第 '+n+' 页'+(match?.total>1?'（命中 '+match.ordinal+'/'+match.total+'；再次点击源码定位查看下一页）':''):'该页坐标格式或定位点超出页面，不显示错误标记。';
  }catch(e){if(g===generation&&r===renderGeneration)message.textContent='页面渲染失败，请尝试其他缩放或下载 PDF：'+(e?.message||String(e))}
  finally{if(task===localTask)task=null;try{p?.cleanup()}catch{}}
 }
 async function open(file,locations=[]){
  close();const g=generation;root.hidden=false;controls();message.textContent='正在读取本机 PDF…';
  try{
   try{syncIndex=createSyncIndex(locations)}catch(e){syncInfo.textContent='定位索引不可用：'+e.message+'；PDF 仍可预览。'}
   const [pdfjs,bytes]=await Promise.all([import('/static/pdf/pdf.mjs'),file.arrayBuffer()]);if(g!==generation)return;
   pdfjs.GlobalWorkerOptions.workerSrc='/static/pdf/pdf.worker.mjs';
   const assets=new URL('/static/pdf/',location.origin);
   const current=pdfjs.getDocument({data:bytes,cMapUrl:new URL('cmaps/',assets).href,iccUrl:new URL('iccs/',assets).href,standardFontDataUrl:new URL('standard_fonts/',assets).href,wasmUrl:new URL('wasm/',assets).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
   loading=current;const opened=await current.promise;if(g!==generation)return;
   doc=opened;navigation.attach(opened);controls();const request=pending;pending=null;if(request){forward(request.path,request.line);return}await render();
  }catch(e){if(g===generation){pending=null;navigation.reset();message.textContent='内置预览不可用，可下载或打开 PDF：'+(e?.message||String(e));controls()}}
 }
 prev.onclick=()=>{if(doc&&page>1)navigate(page-1)};
 next.onclick=()=>{if(doc&&page<doc.numPages)navigate(page+1)};
 zoom.onchange=()=>{scale=Number(zoom.value)||1;void render()};
 function go(){if(!doc)return;const n=validPage(pageInput.value,doc.numPages);if(n===null){message.textContent='请输入 1—'+doc.numPages+' 之间的有效页码。';return}navigate(n)}
 pageButton.onclick=go;pageInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
 controls();
 function forward(path,line){
  if(!doc){if(!root.hidden){pending={path,line};syncInfo.textContent='正在加载 PDF，完成后自动定位。'}else syncInfo.textContent='内置 PDF 预览尚未开启。';return}
  navigation.invalidateJump();
  const hit=nextForwardHit(syncIndex,path,line,marker,doc.numPages);
  if(!hit){marker=null;match=null;syncInfo.textContent='当前行没有可识别的 SyncTeX 点。';void render();return}
  match=hit;marker=hit.point;page=marker.page;void render();
 }
 function place(point,pages){
  if(!doc||doc.numPages!==pages||validPage(point?.page,doc.numPages)===null||!Number.isFinite(point.x)||!Number.isFinite(point.y)||typeof point.path!=='string'||!Number.isSafeInteger(point.line))return false;
  navigation.invalidateJump();pending=null;match=null;marker={...point,native:true};page=point.page;void render();return true;
 }
 // A pending remote hit must not overwrite a later page or zoom choice.
 function capture(){
  if(!doc||root.hidden)return null;
  const g=generation,r=renderGeneration,current=doc;
  return ()=>g===generation&&r===renderGeneration&&doc===current&&!root.hidden;
 }
 return {open,close,forward,place,capture};
}
