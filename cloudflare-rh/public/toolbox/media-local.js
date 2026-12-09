import {mediaCommand,MEDIA_RUNTIME} from './media-local-core.js';
import {inspectSpeechWav} from './media-speech-audio.js';
const $=id=>document.getElementById(id),form=$('localForm'),run=$('run'),cancel=$('cancel'),save=$('save'),progress=$('progress'),status=$('status');
let enabled=false,active=null,outputURL=null,epoch=0;
function controls(){run.disabled=!enabled||!!active;cancel.disabled=!active}
function release(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;save.hidden=true;save.removeAttribute('href')}
function fields(){const op=$('operation').value;$('trimFields').hidden=!['trim','frame'].includes(op);$('durationField').hidden=op!=='trim';$('qualityFields').hidden=op!=='compress';$('speechFields').hidden=op!=='speech';$('speechStart').disabled=op!=='speech';$('speechDuration').disabled=op!=='speech'}
$('operation').addEventListener('change',fields);
function stop(message){epoch++;const current=active;active=null;try{current?.terminate()}catch{}progress.hidden=true;status.textContent=message;controls()}
cancel.addEventListener('click',()=>stop('已取消本地处理'));
$('clear').addEventListener('click',()=>{stop('');release();form.reset();fields()});
addEventListener('pagehide',()=>{stop('');release()});
async function check(){try{const r=await fetch(MEDIA_RUNTIME+'manifest.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});const m=await r.json();enabled=r.ok&&m.wrapper==='0.12.15'&&m.core==='0.12.10'&&m.enabled===true}catch{}$('engineStatus').textContent=enabled?'引擎资源已登记；实际可用性以处理结果为准。':'管理员尚未启用本地 FFmpeg 引擎。网络媒体下载模块不受影响。';controls()}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!enabled||active)return;
 const file=$('file').files[0],operation=$('operation').value,speechStart=$('speechStart').value===''?NaN:Number($('speechStart').value),speechDuration=$('speechDuration').value===''?NaN:Number($('speechDuration').value);let task;try{task=mediaCommand({name:file?.name,size:file?.size,operation,speechStart,speechDuration,start:Number($('start').value),duration:Number($('duration').value),quality:$('quality').value})}catch(e){status.textContent=e.message;return}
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
  const speech=operation==='speech'?inspectSpeechWav(data):null;
  outputURL=URL.createObjectURL(new Blob([data],{type:task.mime}));save.href=outputURL;save.download=task.filename;save.hidden=false;
  status.textContent='处理完成：'+(data.byteLength/1024/1024).toFixed(2)+' MiB。'+(speech?'转写专用 PCM：16 kHz 单声道，'+speech.seconds.toFixed(3)+' 秒。请求起点 '+speechStart.toFixed(3)+' 秒；转写时可填入原媒体起点，实际音轨时间可能受源文件时间戳影响。当前仅生成音频，尚未执行语音识别。':'')+'请保存结果。';
 }catch(e){if(id===epoch&&!timedOut)status.textContent='本地处理失败：'+String(e?.message||e).slice(0,200)}
 finally{clearTimeout(timer);try{ffmpeg?.terminate()}catch{}if(id===epoch){active=null;progress.hidden=true;controls()}}
});
fields();check();
