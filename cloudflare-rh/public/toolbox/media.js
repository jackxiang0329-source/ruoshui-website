const $=id=>document.getElementById(id),form=$('mediaForm'),run=$('resolve'),cancel=$('cancel'),probe=$('probe'),status=$('status'),results=$('results'),probeStatus=$('probeStatus');
let active=null,enabled=false;
function controls(){run.disabled=probe.disabled=!enabled||!!active;cancel.disabled=!active}
function reset(){results.replaceChildren();status.textContent='';probeStatus.textContent=''}
function link(url,label){let u;try{u=new URL(url)}catch{return}if(u.protocol!=='https:'||u.username||u.password||u.port)return;const a=document.createElement('a');a.href=u.href;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';results.append(a)}
async function check(){try{const r=await fetch('/api/media/config',{cache:'no-store',signal:AbortSignal.timeout(8000)});enabled=r.ok&&(await r.json()).enabled===true}catch{}$('availability').textContent=enabled?'媒体服务已配置；实际可用性以解析结果为准。':'媒体服务尚未配置或无法访问，请联系管理员。';controls()}
async function operation(kind,timeout,work){
 if(!enabled||active)return;
 const controller=new AbortController(),out=kind==='probe'?probeStatus:status;
 active=controller;controls();out.textContent=kind==='probe'?'查询实例…':'正在解析…';
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{await work(controller.signal,()=>active===controller&&!controller.signal.aborted)}
 catch(e){if(active===controller)out.textContent=controller.signal.aborted?'请求已取消或超时。':String(e.message||'操作失败').slice(0,500)}
 finally{clearTimeout(timer);if(active===controller){active=null;controls()}}
}
cancel.addEventListener('click',()=>active?.abort());
$('clear').addEventListener('click',()=>{const previous=active;active=null;previous?.abort();form.reset();reset();controls()});
probe.addEventListener('click',()=>{if(!$('access').value){probeStatus.textContent='请输入媒体访问口令。';return}operation('probe',10000,async(signal,current)=>{
 const r=await fetch('/api/media/probe',{method:'POST',headers:{'X-RHMath-Media-Access':$('access').value},cache:'no-store',signal});
 const d=await r.json();if(!current())return;if(!r.ok)throw Error(d.error||'状态查询失败');
 if(d.reachable!==true||typeof d.version!=='string'||!Array.isArray(d.services)||!d.services.every(x=>typeof x==='string'))throw Error('状态响应格式异常');
 probeStatus.textContent='实例可达 · 版本 '+d.version+' · 上游登记平台：'+d.services.join('、')+'（并非每个视频均可下载）';
})});
form.addEventListener('submit',e=>{e.preventDefault();if(!enabled||active||!$('consent').checked)return;reset();
 operation('resolve',30000,async(signal,current)=>{
 const r=await fetch('/api/media/resolve',{method:'POST',headers:{'Content-Type':'application/json','X-RHMath-Media-Access':$('access').value},body:JSON.stringify({url:$('url').value.trim(),downloadMode:$('mode').value,videoQuality:$('quality').value,audioFormat:$('format').value,audioBitrate:$('bitrate').value,filenameStyle:$('filenameStyle').value,disableMetadata:$('disableMetadata').checked}),cache:'no-store',signal});
 const data=await r.json();if(!current())return;if(!r.ok)throw Error((data.error||'解析失败')+(Number.isInteger(data.retryAfter)?'；建议 '+data.retryAfter+' 秒后重试':'')+(data.code?'（'+data.code+'）':''));
 if(['tunnel','redirect'].includes(data.status)){link(data.url,data.filename?'保存：'+data.filename:'打开下载链接')}else if(data.status==='picker'&&Array.isArray(data.picker)){data.picker.forEach((item,i)=>link(item.url,({photo:'图片',video:'视频',gif:'动图'}[item.type]||'媒体')+' '+(i+1)));if(data.audio)link(data.audio,data.audioFilename||'保存背景音频')}else throw Error('无法识别结果');
 status.textContent=results.childElementCount?'解析完成，点击所需文件保存。':'没有有效下载链接。';
 })});
controls();check();
