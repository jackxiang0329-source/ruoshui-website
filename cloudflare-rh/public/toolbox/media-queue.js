// 单批最多 5 个链接、逐个解析；不自动打开下载、不保存历史。
export const MAX_MEDIA_JOBS=5;
export function parseMediaLinks(text){
 if(typeof text!=='string'||text.length>40960)throw Error('输入过长');
 const rows=text.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean);
 if(!rows.length)throw Error('请输入至少一个媒体链接');
 const unique=new Map();
 for(const [i,row] of rows.entries()){
  let url;try{url=new URL(row)}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password||url.port||row.length>8192||/\s/u.test(row))throw Error('第 '+(i+1)+' 个链接无效，仅接受完整 HTTPS 链接');
  url.hash='';unique.set(url.href,url.href);
  if(unique.size>MAX_MEDIA_JOBS)throw Error('每批最多 '+MAX_MEDIA_JOBS+' 个不同链接');
 }
 return [...unique.values()];
}
export function createMediaJobs(urls){
 return urls.map((url,index)=>({id:index+1,url,state:'pending',message:'',files:[]}));
}
export function mediaFiles(data){
 const safe=(value,label)=>{try{if(typeof value!=='string'||value.length>8192)return null;const u=new URL(value),host=u.hostname;if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&host.includes('.')&&!host.endsWith('.')&&!host.includes(':')&&!/^[0-9.]+$/.test(host)&&!/\.(local|internal|localhost|test|invalid|example|onion|home|lan)$/.test(host))return {url:u.href,label:label.slice(0,260)}}catch{}return null};
 if(!data||typeof data!=='object')return [];
 if(['redirect','tunnel'].includes(data.status))return [safe(data.url,typeof data.filename==='string'&&data.filename?'保存：'+data.filename:'打开下载链接')].filter(Boolean);
 if(data.status==='picker'&&Array.isArray(data.picker)&&data.picker.length>=1&&data.picker.length<=100&&data.picker.every(x=>['photo','video','gif'].includes(x?.type))){
  const out=data.picker.map((x,i)=>safe(x?.url,({photo:'图片',video:'视频',gif:'动图'}[x?.type]||'媒体')+' '+(i+1)));
  if(out.some(x=>!x))return [];
  if(data.audio){const audio=safe(data.audio,typeof data.audioFilename==='string'&&data.audioFilename?data.audioFilename:'保存背景音频');if(!audio)return [];out.push(audio)}
  return out;
 }
 return [];
}
export class MediaRequestError extends Error{
 constructor(message,status=0,retryAfter=0){super(message);this.status=status;this.retryAfter=retryAfter}
}
export async function runMediaQueue(jobs,resolve,{signal,onChange=()=>{},now=Date.now}={}){
 for(const job of jobs){
  if(signal?.aborted)return 'cancelled';
  if(!['pending','failed','cancelled'].includes(job.state))continue;
  job.state='running';job.message='';job.files=[];job.resolvedAt=null;onChange(job);
  try{
   const data=await resolve(job.url,signal);
   if(signal?.aborted){job.state='cancelled';job.message='已取消';onChange(job);return 'cancelled'}
   job.files=mediaFiles(data);
   if(!job.files.length)throw new MediaRequestError('未返回可用下载链接');
   job.state='ready';job.resolvedAt=now();job.message='已解析，尚未保存文件';onChange(job);
  }catch(e){
   if(signal?.aborted){job.state='cancelled';job.message='已取消';onChange(job);return 'cancelled'}
   job.state='failed';job.message=String(e?.message||'解析失败').slice(0,500);onChange(job);
   // 鉴权、配置、限流错误会停止整个批次，不自动消耗剩余请求。
   if([401,403,429,503].includes(e?.status))return 'paused';
  }
 }
 return 'finished';
}

// 页面级冷却；保留至截止时间，不自动重试，不持久化口令或任务。
export function createMediaCooldown(now=Date.now){
 let deadline=0;
 return {
  record(seconds){const wait=Number.isInteger(seconds)&&seconds>=0&&seconds<=99999?Math.max(1,seconds):30;deadline=Math.max(deadline,now()+wait*1000);return wait},
  remaining(){return Math.max(0,Math.ceil((deadline-now())/1000))},
  blocked(){return deadline>now()}
 };
}
