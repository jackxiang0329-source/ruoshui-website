import {mediaCommand,MEDIA_RUNTIME} from './media-local-core.js';
import {inspectSpeechWav,planSpeechSegments,exportSpeechSegment,SPEECH_BATCH_MAX_BYTES} from './media-speech-audio.js';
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

// 长 PCM WAV 分段不依赖 FFmpeg 资源；一次只保留源字节与一个导出 Blob。
let batchEpoch=0,batchBytes=null,batchSegments=[],batchURL=null;
const batchForm=$('batchForm'),batchPlan=$('batchPlan'),batchStatus=$('batchStatus'),batchSelect=$('batchSegment');
function batchRevoke(){if(batchURL)URL.revokeObjectURL(batchURL);batchURL=null}
function batchReset(message=''){batchEpoch++;batchRevoke();batchBytes=null;batchSegments=[];batchSelect.replaceChildren();$('batchResults').hidden=true;batchPlan.disabled=false;batchStatus.textContent=message}
function batchSelected(){const s=batchSegments[Number(batchSelect.value)];if(!s)return null;$('batchDetail').textContent='原 WAV 起点 '+(s.startMs/1000).toFixed(3)+' 秒；样本 '+s.startSample+'–'+s.endSample+'（右端不含）；'+(s.reason==='quiet'?'低能量切点':s.reason==='limit'?'长度上限切点':'文件结束')+'。';return s}
batchForm.addEventListener('submit',async e=>{
 e.preventDefault();if(batchPlan.disabled)return;batchReset();const id=batchEpoch,file=$('batchFile').files[0],target=Number($('batchTarget').value);
 if(!file||!/\.wav$/i.test(file.name)||file.size<44||file.size>SPEECH_BATCH_MAX_BYTES||!Number.isInteger(target)||target<10||target>120){batchStatus.textContent='请选择符合大小限制的标准 WAV，目标长度 10–120 整秒。';return}
 batchPlan.disabled=true;batchStatus.textContent='正在读取并分析本地音频…';
 try{const bytes=new Uint8Array(await file.arrayBuffer());if(id!==batchEpoch)return;const plan=planSpeechSegments(bytes,target);if(id!==batchEpoch)return;batchBytes=bytes;batchSegments=plan.segments;
  for(const [i,s] of batchSegments.entries()){const option=document.createElement('option');option.value=String(i);option.textContent='第 '+(i+1)+' 段：'+(s.startMs/1000).toFixed(3)+'–'+(s.endMs/1000).toFixed(3)+' 秒';batchSelect.append(option)}
  $('batchResults').hidden=false;batchSelected();batchStatus.textContent='共 '+batchSegments.length+' 段，保留 '+plan.samples+' 个原始样本。请逐段下载。';
 }catch(e){if(id===batchEpoch)batchReset('分段失败：'+String(e?.message||e).slice(0,200))}finally{if(id===batchEpoch)batchPlan.disabled=false}
});
batchSelect.addEventListener('change',()=>{batchRevoke();batchSelected()});
$('batchSave').addEventListener('click',()=>{try{const s=batchSelected();if(!s||!batchBytes)return;const data=exportSpeechSegment(batchBytes,s);batchRevoke();batchURL=URL.createObjectURL(new Blob([data],{type:'audio/wav'}));const a=document.createElement('a');a.href=batchURL;a.download='rhmath-speech-'+s.startMs+'ms.wav';a.click()}catch(e){batchStatus.textContent='导出失败：'+String(e?.message||e).slice(0,200)}});
for(const id of ['batchFile','batchTarget'])$(id).addEventListener('change',()=>batchReset());
$('batchClear').addEventListener('click',()=>{batchReset();batchForm.reset()});
addEventListener('pagehide',()=>batchReset());
