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
export async function localOcr(id,values,{signal,progress=()=>{}}={}){
 const [file,language,range,password]=values;
 if(!['local-ocr-image','local-ocr-pdf'].includes(id)||!['eng','chi_sim','chi_sim+eng'].includes(language))fail('语言仅支持 eng、chi_sim、chi_sim+eng');
 if(!(file instanceof File)||file.size<1||file.size>MAX)fail('请选择8 MiB以内文件');
 let images=[];
 if(id==='local-ocr-image'){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))fail('仅支持PNG/JPEG/WebP');
  images=[{label:'图片',blob:await normalize(file,signal)}];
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
  const parts=[];let total=0;
  for(const page of images){
   signal?.throwIfAborted();const r=await wait(worker.recognize(page.blob),signal);
   if(typeof r?.data?.text!=='string')fail('OCR结果无效');
   const text=r.data.text.trim();total+=text.length;if(total>100000)fail('识别文字超过10万字符');
   parts.push('--- '+page.label+' ---\n'+(text||'（未识别到文字）'));
  }
  return '本机OCR转录（未经人工校验；不保证公式、手写或表格准确）\n\n'+parts.join('\n\n');
 }finally{signal?.removeEventListener('abort',stop);stop()}
}
