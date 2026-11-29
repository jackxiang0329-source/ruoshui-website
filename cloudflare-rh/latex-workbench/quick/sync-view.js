// Optional local canvas for genuine point-record-based SyncTeX navigation.
import {decodeSync,parseSync,forwardPoint,reversePoint} from './synctex.mjs';
import {standardPage} from './busytex-contract.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
export function bindSyncView({root,canvas,info,prev,next,forward,onSource,currentSource}){
 let generation=0,renderSeq=0,loading=null,doc=null,rendering=null,points=[],page=1,marker=null;
 function buttons(){prev.disabled=!doc||page<=1;next.disabled=!doc||page>=doc.numPages;forward.disabled=!doc}
 function clear(){generation++;renderSeq++;try{rendering?.cancel()}catch{}rendering=null;const old=loading;loading=null;doc=null;points=[];page=1;marker=null;canvas.replaceChildren();root.hidden=true;info.textContent='';buttons();if(old)void old.destroy().catch(()=>{})}
 async function draw(){
  if(!doc)return;const g=generation,r=++renderSeq,current=doc,n=page;try{rendering?.cancel()}catch{}buttons();info.textContent='定位预览：第 '+n+' / '+current.numPages+' 页';
  let pdfPage;
  try{
   pdfPage=await current.getPage(n);if(g!==generation||r!==renderSeq)return;
   const initial=pdfPage.getViewport({scale:1}),scale=Math.min(2,Math.max(0.5,Math.min(1000,canvas.clientWidth||700)/initial.width)),viewport=pdfPage.getViewport({scale}),sheet=document.createElement('canvas');
   sheet.width=Math.ceil(viewport.width);sheet.height=Math.ceil(viewport.height);sheet.style.maxWidth='100%';sheet.style.height='auto';sheet.setAttribute('aria-label','SyncTeX PDF 第 '+n+' 页');
   const task=pdfPage.render({canvas:sheet,viewport,background:'#fff'});rendering=task;await task.promise;if(g!==generation||r!==renderSeq)return;
   // Only standard unrotated, zero-origin pages have this coordinate mapping.
   const supported=standardPage(pdfPage);
   if(supported&&marker?.page===n){const ctx=sheet.getContext('2d');ctx.strokeStyle='#d12626';ctx.lineWidth=2;ctx.beginPath();ctx.arc(marker.x*scale,marker.y*scale,8,0,2*Math.PI);ctx.stroke()}
   sheet.ondblclick=e=>{if(!supported||g!==generation||r!==renderSeq)return;const rect=sheet.getBoundingClientRect();if(!rect.width||!rect.height)return;const x=(e.clientX-rect.left)*sheet.width/rect.width/scale,y=(e.clientY-rect.top)*sheet.height/rect.height/scale;const p=reversePoint(points,n,x,y);if(!p){info.textContent='附近没有可识别的源码点，请尝试双击文字基线附近。';return}onSource(p);info.textContent='近似定位：'+p.path+':'+p.line+' · PDF 第 '+n+' 页'};
   canvas.replaceChildren(sheet);if(!supported)info.textContent+='（此页旋转、非标准单位或裁切原点，坐标定位已关闭）';
  }catch(e){if(g===generation&&r===renderSeq)info.textContent='定位预览失败：'+e.message}finally{try{pdfPage?.cleanup()}catch{}}
 }
 async function open(pdf,sync,paths,main){
  clear();const g=generation;root.hidden=false;info.textContent='正在解析真实 SyncTeX 数据…';
  try{const text=await decodeSync(sync);if(g!==generation)return;const parsed=parseSync(text,paths,main);const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');if(g!==generation)return;pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
   const base=new URL('./pdf-assets/',location.href);loading=pdfjs.getDocument({data:pdf.slice(),cMapUrl:new URL('cmaps/',base).href,iccUrl:new URL('iccs/',base).href,standardFontDataUrl:new URL('standard_fonts/',base).href,wasmUrl:new URL('wasm/',base).href,enableXfa:false,isEvalSupported:false,maxImageSize:24000000});
   const opened=await loading.promise;if(g!==generation)return;doc=opened;points=parsed.filter(p=>p.page<=doc.numPages);if(!points.length)throw Error('没有匹配 PDF 页码的定位记录。');buttons();await draw();
  }catch(e){if(g===generation){info.textContent='SyncTeX 定位不可用：'+e.message+'；原始 PDF 和 SyncTeX 下载不受影响。';doc=null;const failed=loading;loading=null;if(failed)void failed.destroy().catch(()=>{});buttons()}}
 }
 prev.onclick=()=>{if(doc&&page>1){marker=null;page--;void draw()}};
 next.onclick=()=>{if(doc&&page<doc.numPages){marker=null;page++;void draw()}};
 forward.onclick=()=>{if(!doc)return;const {path,line}=currentSource(),p=forwardPoint(points,path,line);if(!p){info.textContent='当前源码行没有准确匹配的 SyncTeX 点，请选择实际排版的正文行。';return}page=p.page;marker=p;void draw()};
 buttons();return {clear,open};
}
