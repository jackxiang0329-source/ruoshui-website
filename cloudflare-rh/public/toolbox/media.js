import {parseMediaLinks,createMediaJobs,runMediaQueue,MediaRequestError,createMediaCooldown} from './media-queue.js';
const $=id=>document.getElementById(id),form=$('mediaForm'),run=$('resolve'),cancel=$('cancel'),retry=$('retry'),probe=$('probe'),status=$('status'),results=$('results'),progress=$('progress');
let active=null,enabled=false,jobs=[],options=null,epoch=0,cooldownTimer=null;
const cooldown=createMediaCooldown();
const labels={pending:'等待',running:'解析中',ready:'已解析',failed:'失败',cancelled:'已取消'};
function controls(){
 const remaining=cooldown.remaining(),blocked=!enabled||!!active||remaining>0;
 run.disabled=blocked;probe.disabled=blocked;cancel.disabled=!active;retry.disabled=blocked||!jobs.some(j=>['pending','failed','cancelled'].includes(j.state));
 for(const button of results.querySelectorAll('[data-media-refresh]'))button.disabled=blocked;
 $('cooldownStatus').textContent=remaining?'服务限流：请等待 '+remaining+' 秒后手动继续。':'';
 clearTimeout(cooldownTimer);cooldownTimer=remaining?setTimeout(controls,1000):null;
}
addEventListener('pagehide',()=>clearTimeout(cooldownTimer));addEventListener('pageshow',controls);
function reset(){jobs=[];options=null;results.replaceChildren();status.textContent='';progress.hidden=true;progress.value=0}
function render(){
 results.replaceChildren();progress.hidden=!jobs.length;progress.max=Math.max(1,jobs.length);progress.value=jobs.filter(j=>['ready','failed','cancelled'].includes(j.state)).length;
 for(const j of jobs){
  const card=document.createElement('article'),title=document.createElement('strong'),source=document.createElement('p'),message=document.createElement('p');
  title.textContent='任务 '+j.id+' · '+labels[j.state];source.textContent=j.url;message.textContent=j.message;card.append(title,source,message);
  for(const file of j.files){const a=document.createElement('a');a.href=file.url;a.textContent=file.label;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';card.append(a)}
  if(j.state==='ready'){const refresh=document.createElement('button');refresh.type='button';refresh.textContent='重新解析此项';refresh.dataset.mediaRefresh='';refresh.disabled=!!active||!enabled||cooldown.blocked();refresh.addEventListener('click',()=>{if(active||cooldown.blocked()||!authorized())return;j.state='pending';execute([j])});card.append(refresh)}
  results.append(card);
 }
 controls();
}
function authorized(){if(!$('access').value.trim()||!$('consent').checked){status.textContent='请输入访问口令并确认下载权限。';return false}return true}
function begin(){if(active||cooldown.blocked())return null;active=new AbortController();controls();return active}
function end(controller){if(active===controller){active=null;render();controls()}}
async function check(){try{const r=await fetch('/api/media/config',{cache:'no-store',signal:AbortSignal.timeout(8000)});enabled=r.ok&&(await r.json()).enabled===true}catch{}$('availability').textContent=enabled?'媒体服务已配置；实际可用性以解析结果为准。':'媒体服务尚未配置或无法访问，请联系管理员。';controls()}
cancel.addEventListener('click',()=>active?.abort());
$('consent').addEventListener('change',()=>{if(!$('consent').checked)active?.abort()});
$('access').addEventListener('input',()=>{if(active)active.abort()});
$('clear').addEventListener('click',()=>{epoch++;active?.abort();form.reset();reset();$('probeStatus').textContent='';controls()});
probe.addEventListener('click',async()=>{if(!enabled||active||cooldown.blocked())return;if(!$('access').value.trim()){$('probeStatus').textContent='请输入媒体访问口令。';return}const controller=begin(),current=epoch,output=$('probeStatus');output.textContent='查询实例…';try{const r=await fetch('/api/media/probe',{method:'POST',headers:{'X-RHMath-Media-Access':$('access').value},cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});let d;try{d=await r.json()}catch{if(r.status===429){cooldown.record();controls()}throw Error('状态响应格式异常')}if(!r.ok){if(r.status===429){cooldown.record(d?.retryAfter);controls()}throw Error(d?.error||'状态查询失败')}if(d.reachable!==true||typeof d.version!=='string'||!Array.isArray(d.services)||!d.services.every(x=>typeof x==='string'))throw Error('状态响应格式异常');if(current===epoch&&!controller.signal.aborted)output.textContent='实例可达 · 版本 '+d.version+' · 上游登记平台：'+d.services.join('、')+'（并非每个视频均可下载）'}catch(e){if(current===epoch)output.textContent=controller.signal.aborted?'已取消':String(e.message||'状态查询失败')}finally{end(controller)}});
async function execute(selected){
 if(!enabled||active||cooldown.blocked()||!authorized()||!options)return;
 const controller=begin(),current=epoch,access=$('access').value,settings={...options};render();status.textContent='队列解析中…';
 const resolve=async(url,signal)=>{
  if(signal.aborted||!$('consent').checked||$('access').value!==access){controller.abort();throw new MediaRequestError('授权已变化，停止队列')}
  let r;try{r=await fetch('/api/media/resolve',{method:'POST',headers:{'Content-Type':'application/json','X-RHMath-Media-Access':access},body:JSON.stringify({url,...settings}),cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])})}catch(e){throw new MediaRequestError(signal.aborted?'已取消':'网络异常或单项请求超时')}
  let data;try{data=await r.json()}catch{if(r.status===429){cooldown.record();controls()}throw new MediaRequestError('服务响应格式异常',r.status)}
  if(!data||typeof data!=='object'||Array.isArray(data)){if(r.status===429){cooldown.record();controls()}throw new MediaRequestError('服务响应格式异常',r.status)}
  if(!r.ok){const wait=r.status===429?'；'+cooldown.record(data?.retryAfter)+' 秒后可重试':'';if(r.status===429)controls();throw new MediaRequestError((data.error||'解析失败')+wait+(data.code?'（'+data.code+'）':''),r.status,data.retryAfter)}
  return data;
 };
 try{const result=await runMediaQueue(selected,resolve,{signal:controller.signal,onChange:()=>{if(current===epoch)render()}});if(current===epoch){const ready=jobs.filter(j=>j.state==='ready').length;status.textContent=(result==='paused'?'队列已暂停，请检查鉴权、限流或服务配置后手动继续。':result==='cancelled'?'队列已停止，未完成项可手动继续。':'本次解析结束。')+' 已解析 '+ready+'/'+jobs.length+' 项，文件仍需手动保存。'}}catch{if(current===epoch)status.textContent='队列异常停止，请重新操作。'}finally{end(controller)}
}
form.addEventListener('submit',e=>{e.preventDefault();if(!enabled||active||cooldown.blocked()||!authorized())return;let urls;try{urls=parseMediaLinks($('url').value)}catch(e){status.textContent=e.message;return}jobs=createMediaJobs(urls);options={downloadMode:$('mode').value,videoQuality:$('quality').value,audioFormat:$('format').value,audioBitrate:$('bitrate').value,filenameStyle:$('filenameStyle').value,disableMetadata:$('disableMetadata').checked};execute(jobs)});
retry.addEventListener('click',()=>{if(!active)execute(jobs)});
controls();check();
