// Local PDF text/outline navigation. No external destinations, OCR, or uploads.
export const MAX_SCAN_PAGES=100,MAX_PAGE_TEXT=262144,MAX_OUTLINE=300;
// PDF text extraction may insert discretionary soft hyphens and zero-width spaces.
function normalizeSearchText(value){return String(value).normalize('NFKC').replace(/[\s\u00ad\u200b]+/gu,'').toLowerCase()}
export function searchTerm(value){
 const term=normalizeSearchText(value);
 if(!term||term.length>120)throw Error('请输入 1—120 个有效搜索字符');
 return term;
}
export function scanRange(start,end,total){
 if(!/^\d+$/.test(String(start))||!/^\d+$/.test(String(end)))throw Error('请输入整数页码');
 const a=Number(start),b=Number(end);
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b<a||b>total||b-a+1>MAX_SCAN_PAGES)throw Error('页码范围无效；每次最多搜索 100 页');
 return [a,b];
}
export function outlineRows(items){
 const stack=[{items:Array.isArray(items)?items:[],i:0,depth:0}],rows=[];
 let visited=0,depthLimited=false;
 while(stack.length&&visited<MAX_OUTLINE){
  const top=stack.at(-1);if(top.i>=top.items.length){stack.pop();continue}
  const item=top.items[top.i++];visited++;if(!item||typeof item!=='object')continue;
  // Ignore URLs, actions and attachments, even when an item also has a destination.
  if(!item.url&&!item.unsafeUrl&&!item.action&&!item.attachment&&(typeof item.dest==='string'||Array.isArray(item.dest)))rows.push({title:String(item.title||'未命名').slice(0,160),depth:top.depth,dest:item.dest});
  if(Array.isArray(item.items)&&item.items.length){if(top.depth<12)stack.push({items:item.items,i:0,depth:top.depth+1});else depthLimited=true}
 }
 return {rows,truncated:depthLimited||stack.some(x=>x.i<x.items.length)};
}
export async function destinationPage(doc,destination){
 const dest=typeof destination==='string'?await doc.getDestination(destination):destination;
 if(!Array.isArray(dest)||!dest.length)throw Error('目录目标不可识别');
 const ref=dest[0];let index;
 if(Number.isSafeInteger(ref))index=ref;
 else if(ref&&typeof ref==='object'&&Number.isSafeInteger(ref.num)&&Number.isSafeInteger(ref.gen)&&ref.num>0&&ref.gen>=0)index=await doc.getPageIndex(ref);
 else throw Error('目录目标不可识别');
 if(!Number.isSafeInteger(index)||index<0||index>=doc.numPages)throw Error('目录页码无效');
 return index+1;
}
export async function scanPdf(doc,term,range,{signal,onPage=()=>{}}){
 const pages=[],skipped=[];
 for(let n=range[0];n<=range[1];n++){
  signal.throwIfAborted();let page,reader,abort;let text='',limited=false;
  try{
   page=await doc.getPage(n);signal.throwIfAborted();
   reader=page.streamTextContent().getReader();
   abort=()=>{void reader.cancel().catch(()=>{})};
   signal.addEventListener('abort',abort,{once:true});
   signal.throwIfAborted();
   while(true){
    const result=await reader.read();signal.throwIfAborted();if(result.done)break;
    for(const item of result.value.items||[]){
     if(typeof item.str!=='string')continue;
     if(text.length+item.str.length+1>MAX_PAGE_TEXT){limited=true;break}
     text+=item.str+' ';
    }
    if(limited){await reader.cancel();break}
   }
   if(normalizeSearchText(text).includes(term))pages.push(n);
   if(limited)skipped.push(n);
  }catch(e){signal.throwIfAborted();skipped.push(n)}
  finally{if(abort)signal.removeEventListener('abort',abort);try{reader?.releaseLock()}catch{}try{page?.cleanup()}catch{}}
  signal.throwIfAborted();onPage(n);
 }
 return {pages,skipped};
}
export function bindPdfNavigation({outlineButton,outlineList,outlineInfo,query,first,last,searchButton,cancelButton,results,searchInfo,go}){
 let doc=null,epoch=0,outlineRun=0,jumpRun=0,controller=null;
 const invalidateJump=()=>{jumpRun++};
 const reset=()=>{epoch++;outlineRun++;invalidateJump();controller?.abort();controller=null;doc=null;outlineList.replaceChildren();results.replaceChildren();outlineInfo.textContent='';searchInfo.textContent='';outlineButton.disabled=true;searchButton.disabled=true;cancelButton.disabled=true;first.disabled=last.disabled=query.disabled=true};
 function attach(pdf){reset();doc=pdf;first.value='1';last.value=String(Math.min(pdf.numPages,MAX_SCAN_PAGES));first.max=last.max=String(pdf.numPages);first.disabled=last.disabled=query.disabled=false;outlineButton.disabled=searchButton.disabled=false}
 outlineButton.onclick=async()=>{
  if(!doc)return;const pdf=doc,e=epoch,run=++outlineRun;invalidateJump();outlineList.replaceChildren();outlineInfo.textContent='读取 PDF 内嵌目录…';outlineButton.disabled=true;
  try{const data=outlineRows(await pdf.getOutline());if(e!==epoch||run!==outlineRun)return;
   for(const row of data.rows){const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent=row.title;b.style.marginLeft=Math.min(row.depth,5)*8+'px';b.onclick=async()=>{const jump=++jumpRun;try{const n=await destinationPage(pdf,row.dest);if(e===epoch&&run===outlineRun&&jump===jumpRun)go(n)}catch(err){if(e===epoch&&run===outlineRun&&jump===jumpRun)outlineInfo.textContent=err.message}};li.append(b);outlineList.append(li)}
   outlineInfo.textContent=data.rows.length?'可定位书签 '+data.rows.length+' 条'+(data.truncated?'（达到条数或深度上限，目录不完整）':''):'没有可定位的内嵌书签；请使用页码或搜索。';
  }catch(e2){if(e===epoch&&run===outlineRun)outlineInfo.textContent='目录读取失败：'+e2.message}
  finally{if(e===epoch&&run===outlineRun)outlineButton.disabled=false}
 };
 function stop(){if(!controller)return;controller.abort();controller=null;cancelButton.disabled=true;searchButton.disabled=!doc;searchInfo.textContent='搜索已取消，未完成范围不计入结果。'}
 cancelButton.onclick=stop;
 searchButton.onclick=async()=>{
  if(!doc||controller)return;
  let term,range;try{term=searchTerm(query.value);range=scanRange(first.value,last.value,doc.numPages)}catch(e){searchInfo.textContent=e.message;return}
  const pdf=doc,e=epoch,job=new AbortController();controller=job;results.replaceChildren();searchButton.disabled=true;cancelButton.disabled=false;
  try{
   const found=await scanPdf(pdf,term,range,{signal:job.signal,onPage:n=>{if(e===epoch&&controller===job)searchInfo.textContent='已搜索至第 '+n+' / '+range[1]+' 页'}});
   if(e!==epoch||controller!==job)return;
   for(const n of found.pages){const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.textContent='第 '+n+' 页';b.onclick=()=>{if(e===epoch){invalidateJump();go(n)}};li.append(b);results.append(li)}
   searchInfo.textContent='第 '+range[0]+'—'+range[1]+' 页中找到 '+found.pages.length+' 个匹配页面。'+(found.skipped.length?'部分或全部未读取 '+found.skipped.length+' 页；结果不完整。':'')+' 仅检索 PDF 可提取文本，不识别图片公式或扫描件。';
  }catch(err){if(e===epoch&&controller===job)searchInfo.textContent='搜索未完成：'+err.message}
  finally{if(e===epoch&&controller===job){controller=null;searchButton.disabled=false;cancelButton.disabled=true}}
 };
 query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!searchButton.disabled)searchButton.click()}});
 reset();return {attach,reset,invalidateJump};
}

// SyncTeX points are in standard PDF points, measured from the top-left.
export function pointOnPage(point,width,height){
 return !!point&&[point.x,point.y,width,height].every(Number.isFinite)&&width>0&&height>0&&point.x>=0&&point.y>=0&&point.x<=width&&point.y<=height;
}
