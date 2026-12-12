import {mediaCommand,MEDIA_RUNTIME,validMediaManifest} from './media-local-core.js';
const $=id=>document.getElementById(id),form=$('localForm'),run=$('run'),cancel=$('cancel'),save=$('save'),progress=$('progress'),status=$('status');
let enabled=false,active=null,outputURL=null,epoch=0;
function controls(){const busy=!!active;run.disabled=!enabled||busy;cancel.disabled=!busy;$('file').disabled=busy;$('operation').disabled=busy;form.setAttribute('aria-busy',String(busy));fields()}
function release(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;save.hidden=true;save.removeAttribute('href')}
function fields(){const op=$('operation').value,hasStart=['trim','frame'].includes(op),hasDuration=op==='trim',hasQuality=op==='compress';$('trimFields').hidden=!hasStart;$('durationField').hidden=!hasDuration;$('qualityFields').hidden=!hasQuality;$('start').disabled=!!active||!hasStart;$('duration').disabled=!!active||!hasDuration;$('quality').disabled=!!active||!hasQuality}
// 文件或有效参数变化后，旧下载结果不再对应当前任务，立即撤销旧 URL。
function invalidateResult(){if(active)return;if(outputURL){release();status.textContent='处理参数已改变，请重新处理。'}}
$('operation').addEventListener('change',()=>{invalidateResult();fields()});
for(const id of ['file','start','duration','quality'])$(id).addEventListener('change',()=>{if(!$(id).disabled)invalidateResult()});
// 数值输入尚未失焦时也不可继续下载与当前参数不一致的旧结果。
for(const id of ['start','duration'])$(id).addEventListener('input',()=>{if(!$(id).disabled)invalidateResult()});
function stop(message){epoch++;const current=active;active=null;try{current?.terminate()}catch{}progress.hidden=true;status.textContent=message;controls()}
cancel.addEventListener('click',()=>stop('已取消本地处理'));
$('clear').addEventListener('click',()=>{stop('');release();form.reset();fields()});
addEventListener('pagehide',()=>{stop('');release()});
async function check(){try{const r=await fetch(MEDIA_RUNTIME+'manifest.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});const m=await r.json();enabled=r.ok&&validMediaManifest(m)}catch{}$('engineStatus').textContent=enabled?'引擎资源已登记；实际可用性以处理结果为准。':'本地 FFmpeg 引擎尚未启用或资源核验失败；不会上传文件或尝试远程转码。';controls()}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!enabled||active)return;
 const file=$('file').files[0];let task;try{task=mediaCommand({name:file?.name,size:file?.size,operation:$('operation').value,start:$('start').disabled?0:$('start').valueAsNumber,duration:$('duration').disabled?10:$('duration').valueAsNumber,quality:$('quality').disabled?'balanced':$('quality').value})}catch(e){release();status.textContent=e.message;return}
 release();const id=++epoch;let ffmpeg=null;let timedOut=false;
 // 在动态导入阶段也锁定操作；终止后不允许迟到任务更新界面。
 active={terminate:()=>ffmpeg?.terminate()};controls();status.textContent='正在加载本地引擎…';progress.hidden=false;progress.removeAttribute('value');
 const timer=setTimeout(()=>{if(id===epoch){timedOut=true;stop('处理超时，已终止；请选取更短或更小的文件。')}},180000);
 try{
  const {FFmpeg}=await import(MEDIA_RUNTIME+'wrapper/index.js');if(id!==epoch)return;
  ffmpeg=new FFmpeg();
  await ffmpeg.load({coreURL:new URL(MEDIA_RUNTIME+'core/ffmpeg-core.js',location.origin).href,wasmURL:new URL(MEDIA_RUNTIME+'core/ffmpeg-core.wasm',location.origin).href});
  if(id!==epoch)return;
  status.textContent='正在本机处理…';
  const bytes=new Uint8Array(await file.arrayBuffer());if(id!==epoch)return;await ffmpeg.writeFile(task.input,bytes);if(id!==epoch)return;
  const code=await ffmpeg.exec(task.args,150000);if(id!==epoch)return;
  if(code!==0)throw Error('引擎处理失败（退出码 '+code+'），请检查媒体类型、长度或资源限制。');
  const data=await ffmpeg.readFile(task.output);if(id!==epoch)return;
  if(!(data instanceof Uint8Array)||data.byteLength===0||data.byteLength>=64*1024*1024)throw Error('结果为空或达到输出上限，未交付可能截断的文件。');
  outputURL=URL.createObjectURL(new Blob([data],{type:task.mime}));save.href=outputURL;save.download=task.filename;save.hidden=false;
  status.textContent='处理完成：'+(data.byteLength/1024/1024).toFixed(2)+' MiB。请保存结果。';
 }catch(e){if(id===epoch&&!timedOut)status.textContent='本地处理失败：'+String(e?.message||e).slice(0,200)}
 finally{clearTimeout(timer);try{ffmpeg?.terminate()}catch{}if(id===epoch){active=null;progress.hidden=true;controls()}}
});
fields();check();
