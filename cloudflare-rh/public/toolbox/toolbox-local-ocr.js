// Same-origin static OCR runtime. No upload, no remote URL input, no CDN fallback.
const fail=m=>{throw Error(m)},MAX=8*1024*1024;
function wait(promise,signal){
 if(signal?.aborted)return Promise.reject(Error('已取消'));
 return new Promise((resolve,reject)=>{const abort=()=>reject(Error('已取消'));signal?.addEventListener('abort',abort,{once:true});promise.then(resolve,reject).finally(()=>signal?.removeEventListener('abort',abort))});
}
async function normalize(blob,signal){
 signal?.throwIfAborted();const bitmap=await createImageBitmap(blob);
 try{
  if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>12000000)fail('图像像素超限（1200万）');
  const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0);
  try{return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('图像编码失败')),'image/png'))}finally{c.width=c.height=1}
 }finally{bitmap.close()}
}
// User-specified grid boundaries, not automatic table detection.
export function gridBounds(raw,limit=12){
 const s=String(raw??'').split(',').map(x=>x.trim());
 if(s.length<2||s.length>limit+1||s.some(x=>!(/^(?:0|[1-9]\d*)(?:\.\d+)?$/).test(x)))fail('边界使用0–100的逗号分隔百分数');
 const a=s.map(Number);if(a[0]!==0||a.at(-1)!==100||a.some((v,i)=>i>0&&v-a[i-1]<2))fail('边界须从0到100严格递增，每格至少2%');
 return a;
}
async function tableImages(file,rowRaw,colRaw,signal){
 const rows=gridBounds(rowRaw),cols=gridBounds(colRaw,10);
 if((rows.length-1)*(cols.length-1)>36)fail('最多36个单元格');
 signal?.throwIfAborted();const bitmap=await createImageBitmap(file),out=[];
 try{
  if(bitmap.width*bitmap.height>12000000)fail('图像像素超限');
  for(let r=0;r<rows.length-1;r++)for(let c=0;c<cols.length-1;c++){
   signal?.throwIfAborted();
   const x0=Math.round(bitmap.width*cols[c]/100),x1=Math.round(bitmap.width*cols[c+1]/100),y0=Math.round(bitmap.height*rows[r]/100),y1=Math.round(bitmap.height*rows[r+1]/100);
   const inset=Math.min(4,Math.floor(Math.min(x1-x0,y1-y0)/12)),w=x1-x0-2*inset,h=y1-y0-2*inset;
   if(w<20||h<20)fail('单元格太小，请先裁剪或放大图片');
   const scale=Math.min(2,1200/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.round(w*scale)+24;canvas.height=Math.round(h*scale)+24;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,x0+inset,y0+inset,w,h,12,12,canvas.width-24,canvas.height-24);
   try{const blob=await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('单元格编码失败')),'image/png'));out.push({label:'R'+(r+1)+'C'+(c+1),blob,row:r,col:c})}finally{canvas.width=canvas.height=1}
  }
  return {images:out,rowCount:rows.length-1,colCount:cols.length-1};
 }finally{bitmap.close()}
}
export async function localOcr(id,values,{signal,progress=()=>{}}={}){
 const [file,language,range,password]=values;
 if(!['local-ocr-image','local-ocr-pdf','local-ocr-table'].includes(id)||!['eng','chi_sim','chi_sim+eng'].includes(language))fail('语言仅支持 eng、chi_sim、chi_sim+eng');
 if(!(file instanceof File)||file.size<1||file.size>MAX)fail('请选择8 MiB以内文件');
 let images=[],grid=null;
 if(id==='local-ocr-image'||id==='local-ocr-table'){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))fail('仅支持PNG/JPEG/WebP');
  if(id==='local-ocr-table'){grid=await tableImages(file,range,password,signal);images=grid.images}else images=[{label:'图片',blob:await normalize(file,signal)}];
 }else{
  const indices=String(range).split(',').map(s=>s.trim());if(!indices.length||indices.length>5||indices.some(s=>!/^[1-9]\d{0,3}$/.test(s))||new Set(indices).size!==indices.length)fail('请明确填写1–5个不同页码，如 1,2,3');
  const {processPdf}=await import('./toolbox-pdf.js');
  const pages=await processPdf('pdf-to-images',[file,indices.join(','),password||'']);
  if(pages.length!==indices.length)fail('PDF页数不一致');
  for(const [i,p] of pages.entries())images.push({label:'原PDF第 '+indices[i]+' 页',blob:p.blob});
 }
 signal?.throwIfAborted();
 const module=await import('/static/ocr/tesseract.esm.min.js');const createWorker=module.createWorker??module.default?.createWorker;if(typeof createWorker!=='function')fail('OCR运行时缺少 createWorker 导出');
 signal?.throwIfAborted();
 const base=location.origin+'/static/ocr';
 let worker=null,stopped=false;
 const stop=()=>{stopped=true;if(worker)void worker.terminate().catch(()=>{})};
 signal?.addEventListener('abort',stop,{once:true});
 try{
  progress('加载本地 OCR 模型…');
  const pending=createWorker(language.split('+'),1,{workerPath:base+'/worker.min.js',corePath:base+'/tesseract-core-lstm.wasm.js',langPath:base,workerBlobURL:false,cacheMethod:'none',gzip:true,logger:m=>{if(!stopped)progress('本机 OCR：'+String(m.status||'处理中')+' '+Math.round((Number(m.progress)||0)*100)+'%')}});
  pending.then(w=>{worker=w;if(stopped||signal?.aborted)void w.terminate().catch(()=>{})},()=>{});
  worker=await wait(pending,signal);signal?.throwIfAborted();
  if(grid)await wait(worker.setParameters({tessedit_pageseg_mode:'6'}),signal);
  const parts=[],cells=grid?Array.from({length:grid.rowCount},()=>Array(grid.colCount).fill('')):null;let total=0;
  for(const page of images){
   signal?.throwIfAborted();const r=await wait(worker.recognize(page.blob),signal);
   if(typeof r?.data?.text!=='string')fail('OCR结果无效');
   const text=r.data.text.trim();total+=text.length;if(total>100000)fail('识别文字超过10万字符');
   if(grid){if(text.length>480)fail('单元格超过480字符，请缩小识别范围');cells[page.row][page.col]=text.replace(/[\u0000-\u001f\ufffe\uffff]/gu,' ');progress('已识别单元格 '+(parts.length+1)+' / '+images.length)}
   parts.push('--- '+page.label+' ---\n'+(text||'（未识别到文字）'));
  }
  if(grid){const {ocrTableWorkbook}=await import('/toolbox/office.mjs');signal?.throwIfAborted();return {item:ocrTableWorkbook(cells),cells}}
  return '本机OCR转录（未经人工校验；不保证公式、手写或表格准确）\n\n'+parts.join('\n\n');
 }finally{signal?.removeEventListener('abort',stop);stop()}
}
