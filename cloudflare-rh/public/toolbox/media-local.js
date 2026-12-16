import {mediaCommand,MEDIA_RUNTIME,validMediaManifest} from './media-local-core.js';
import {inspectSpeechWav,inspectLongSpeechWav,validateSpeechPlan,SPEECH_BATCH_MAX_BYTES,validateSpeechSpectrogram} from './media-speech-audio.js';
const $=id=>document.getElementById(id),form=$('localForm'),run=$('run'),cancel=$('cancel'),save=$('save'),progress=$('progress'),status=$('status');
let enabled=false,active=null,outputURL=null,epoch=0;
function controls(){const busy=!!active||batchBusy;run.disabled=!enabled||busy;cancel.disabled=!active;batchPlan.disabled=busy;batchSelect.disabled=busy;$('previewRun').disabled=busy||!batchURL;$('previewMode').disabled=busy;$('file').disabled=busy;$('operation').disabled=busy;form.setAttribute('aria-busy',String(busy));fields()}
function release(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;save.hidden=true;save.removeAttribute('href')}
function fields(){const op=$('operation').value,hasStart=['trim','frame'].includes(op),hasDuration=op==='trim',hasQuality=op==='compress';$('trimFields').hidden=!hasStart;$('durationField').hidden=!hasDuration;$('qualityFields').hidden=!hasQuality;$('start').disabled=!!active||batchBusy||!hasStart;$('duration').disabled=!!active||batchBusy||!hasDuration;$('quality').disabled=!!active||batchBusy||!hasQuality;const speech=['speech','speech-long'].includes(op);$('speechFields').hidden=!speech;$('speechStart').disabled=!!active||batchBusy||!speech;$('speechDuration').disabled=!!active||batchBusy||!speech;const limit=op==='speech-long'?900:120;$('speechDuration').max=String(limit);if(Number($('speechDuration').value)>limit)$('speechDuration').value=String(limit)}
// 文件或有效参数变化后，旧下载结果不再对应当前任务，立即撤销旧 URL。
function invalidateResult(){if(active)return;if(outputURL){release();status.textContent='处理参数已改变，请重新处理。'}}
$('operation').addEventListener('change',()=>{invalidateResult();fields();if($('operation').value==='speech-long')$('speechDuration').value='900'});
for(const id of ['file','start','duration','quality','speechStart','speechDuration'])$(id).addEventListener('change',()=>{if(!$(id).disabled)invalidateResult()});
// 数值输入尚未失焦时也不可继续下载与当前参数不一致的旧结果。
for(const id of ['start','duration','speechStart','speechDuration'])$(id).addEventListener('input',()=>{if(!$(id).disabled)invalidateResult()});
function stop(message){epoch++;const current=active;active=null;try{current?.terminate()}catch{}progress.hidden=true;status.textContent=message;controls()}
cancel.addEventListener('click',()=>stop('已取消本地处理'));
$('clear').addEventListener('click',()=>{stop('');release();form.reset();fields()});
addEventListener('pagehide',()=>{stop('');release()});
async function check(){try{const r=await fetch(MEDIA_RUNTIME+'manifest.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});const m=await r.json();enabled=r.ok&&validMediaManifest(m)}catch{}$('engineStatus').textContent=enabled?'引擎资源已登记；实际可用性以处理结果为准。':'本地 FFmpeg 引擎尚未启用或资源核验失败；不会上传文件或尝试远程转码。';controls()}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!enabled||active||batchBusy)return;
 const file=$('file').files[0],operation=$('operation').value,speechStart=$('speechStart').disabled?0:$('speechStart').valueAsNumber,speechDuration=$('speechDuration').disabled?120:$('speechDuration').valueAsNumber;let task;try{task=mediaCommand({name:file?.name,size:file?.size,operation,speechStart,speechDuration,start:$('start').disabled?0:$('start').valueAsNumber,duration:$('duration').disabled?10:$('duration').valueAsNumber,quality:$('quality').disabled?'balanced':$('quality').value})}catch(e){release();status.textContent=e.message;return}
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
  const speech=operation==='speech'?inspectSpeechWav(data):operation==='speech-long'?inspectLongSpeechWav(data):null;
  outputURL=URL.createObjectURL(new Blob([data],{type:task.mime}));save.href=outputURL;save.download=task.filename;save.hidden=false;
  status.textContent='处理完成：'+(data.byteLength/1024/1024).toFixed(2)+' MiB。'+(speech?'转写专用 PCM：16 kHz 单声道，'+speech.seconds.toFixed(3)+' 秒。请求起点 '+speechStart.toFixed(3)+' 秒；转写时可填入原媒体起点，实际音轨时间可能受源文件时间戳影响。当前仅生成音频，尚未执行语音识别。'+(operation==='speech-long'?' 可保存后导入长 WAV 自动分段或连续转写；输出最多为所请求的时间窗。':'')+'':'')+'请保存结果。';
 }catch(e){if(id===epoch&&!timedOut)status.textContent='本地处理失败：'+String(e?.message||e).slice(0,200)}
 finally{clearTimeout(timer);try{ffmpeg?.terminate()}catch{}if(id===epoch){active=null;progress.hidden=true;controls()}}
});
// Worker 持有源 PCM，页面只接收计划和所选分段；旧任务消息不得覆盖新任务。
let batchEpoch=0,batchWorker=null,batchSegments=[],batchURL=null,batchBusy=false,batchTimer=null,previewURL=null,previewPending=false;
const batchForm=$('batchForm'),batchPlan=$('batchPlan'),batchStatus=$('batchStatus'),batchSelect=$('batchSegment'),batchSave=$('batchSave'),batchCancel=$('batchCancel'),batchProgress=$('batchProgress');
function batchControls(busy){batchBusy=busy;batchPlan.disabled=busy||!!active;batchSelect.disabled=busy||!!active;batchCancel.disabled=!busy;controls()}
function batchRevoke(){previewRelease();if(batchURL)URL.revokeObjectURL(batchURL);batchURL=null;batchSave.hidden=true;batchSave.removeAttribute('href')}
function batchReset(message=''){batchEpoch++;previewPending=false;clearTimeout(batchTimer);batchTimer=null;batchWorker?.terminate();batchWorker=null;batchRevoke();batchSegments=[];batchSelect.replaceChildren();$('batchResults').hidden=true;batchProgress.hidden=true;batchProgress.value=0;batchControls(false);batchStatus.textContent=message}
function batchWatch(ms){clearTimeout(batchTimer);const id=batchEpoch;batchTimer=setTimeout(()=>{if(id===batchEpoch)batchReset('分段任务超时，已释放资源。')},ms)}
function batchSelected(){const s=batchSegments[Number(batchSelect.value)];if(!s)return null;$('batchDetail').textContent='原 WAV 起点 '+(s.startMs/1000).toFixed(3)+' 秒；样本 '+s.startSample+'–'+s.endSample+'（右端不含）；'+(s.reason==='quiet'?'低能量切点':s.reason==='limit'?'长度上限切点':'文件结束')+'。';return s}
function batchPrepare(){
 if(active||!batchWorker||!batchSelected())return;
 batchRevoke();batchControls(true);batchStatus.textContent='正在准备所选分段…';batchWatch(15000);
 try{batchWorker.postMessage({type:'export',index:Number(batchSelect.value)})}catch(e){batchReset('导出失败：'+String(e?.message||e).slice(0,200))}
}
batchForm.addEventListener('submit',e=>{
 e.preventDefault();if(batchBusy||active)return;batchReset();const id=batchEpoch,file=$('batchFile').files[0],target=Number($('batchTarget').value);
 if(!file||!/\.wav$/i.test(file.name)||file.size<44||file.size>SPEECH_BATCH_MAX_BYTES||!Number.isInteger(target)||target<10||target>120){batchStatus.textContent='请选择符合大小限制的标准 WAV，目标长度 10–120 整秒。';return}
 batchControls(true);batchStatus.textContent='正在独立线程读取并分析本地音频…';batchProgress.hidden=false;batchWatch(60000);
 try{
  const worker=new Worker('/toolbox/media-speech-worker.js',{type:'module'});batchWorker=worker;
  worker.onmessage=({data})=>{
   if(id!==batchEpoch||worker!==batchWorker)return;
   try{
    if(data?.type==='progress'){if(!Number.isInteger(data.percent)||data.percent<0||data.percent>100)throw Error('进度无效');batchProgress.value=Math.max(batchProgress.value,data.percent);return}
    if(data?.type==='error')throw Error(data.message||'Worker 分段失败');
    if(data?.type==='plan'){
     if(batchSegments.length)throw Error('重复分段计划');const plan=validateSpeechPlan(data.plan,target);batchSegments=plan.segments;
     for(const [i,s] of batchSegments.entries()){const option=document.createElement('option');option.value=String(i);option.textContent='第 '+(i+1)+' 段：'+(s.startMs/1000).toFixed(3)+'–'+(s.endMs/1000).toFixed(3)+' 秒';batchSelect.append(option)}
     $('batchResults').hidden=false;batchProgress.hidden=true;batchPrepare();return
    }
    if(data?.type==='export'){
     const s=batchSelected();if(!s||data.index!==Number(batchSelect.value)||!(data.wav instanceof ArrayBuffer)||inspectSpeechWav(new Uint8Array(data.wav)).samples!==s.endSample-s.startSample)throw Error('导出分段校验失败');
     clearTimeout(batchTimer);batchTimer=null;batchRevoke();batchURL=URL.createObjectURL(new Blob([data.wav],{type:'audio/wav'}));batchSave.href=batchURL;batchSave.download='rhmath-speech-'+s.startMs+'ms.wav';batchSave.hidden=false;batchControls(false);batchStatus.textContent='共 '+batchSegments.length+' 段，所选 WAV 已准备，可下载。';return
    }
    if(data?.type==='preview-error'){
     if(!previewPending||data.index!==Number(batchSelect.value))throw Error('试听响应不匹配');
     previewPending=false;clearTimeout(batchTimer);batchTimer=null;previewRelease();batchControls(false);batchStatus.textContent='增强试听未完成：'+String(data.message||'未知错误').slice(0,200);return
    }
    if(data?.type==='preview'){
     const s=batchSelected();if(!previewPending||!s||data.index!==Number(batchSelect.value)||!(data.wav instanceof ArrayBuffer)||inspectSpeechWav(new Uint8Array(data.wav)).samples!==s.endSample-s.startSample)throw Error('试听音频校验失败');
     const n=s.endSample-s.startSample;validatePreview(data.original,n);validatePreview(data.enhanced,n);validateSpeechSpectrogram(data.originalSpectrogram,n);validateSpeechSpectrogram(data.enhancedSpectrogram,n);
     if(!Array.isArray(data.warnings)||data.warnings.length>20||data.warnings.some(w=>typeof w!=='string'||w.length>200))throw Error('试听警告无效');
     previewPending=false;clearTimeout(batchTimer);batchTimer=null;previewRelease();
     previewURL=URL.createObjectURL(new Blob([data.wav],{type:'audio/wav'}));$('previewOriginal').src=batchURL;$('previewEnhanced').src=previewURL;$('previewSave').href=previewURL;$('previewSave').download='rhmath-enhanced-'+s.startMs+'ms.wav';
     drawPreview('previewWave',data.original.waveform,data.enhanced.waveform,true);drawPreview('previewSpectrum',data.original.spectrum,data.enhanced.spectrum,false);
     drawSpectrogram('originalSpectrogram',data.originalSpectrogram);drawSpectrogram('enhancedSpectrogram',data.enhancedSpectrogram);previewSeekInfo={startMs:s.startMs,samples:n};$('previewSeek').value='0';$('previewSeek').disabled=false;$('previewSeekApply').disabled=false;updatePreviewPosition();
     const db=x=>x>0?(20*Math.log10(x)).toFixed(1)+' dBFS':'−∞ dBFS';
     $('previewSummary').textContent='RMS '+db(data.original.rms)+' → '+db(data.enhanced.rms)+'；峰值 '+db(data.original.peak)+' → '+db(data.enhanced.peak)+'。'+data.warnings.join('；');
     $('previewResults').hidden=false;batchControls(false);batchStatus.textContent='当前分段试听及分析已准备。';return
    }
    throw Error('未知 Worker 响应');
   }catch(e){batchReset('分段失败：'+String(e?.message||e).slice(0,200))}
  };
  worker.onerror=worker.onmessageerror=()=>{if(id===batchEpoch)batchReset('分段 Worker 加载或通信失败。')};
  worker.postMessage({type:'plan',file,target});
 }catch(e){batchReset('分段失败：'+String(e?.message||e).slice(0,200))}
});
batchSelect.addEventListener('change',()=>{if(!batchBusy)batchPrepare()});
for(const id of ['batchFile','batchTarget'])$(id).addEventListener('change',()=>batchReset());
batchCancel.addEventListener('click',()=>batchReset('已取消分段并释放资源。'));
$('batchClear').addEventListener('click',()=>{batchReset();batchForm.reset()});
addEventListener('pagehide',()=>batchReset());
let previewSeekInfo=null;
function previewRelease(){
 previewSeekInfo=null;$('previewSeek').disabled=true;$('previewSeekApply').disabled=true;$('previewPosition').textContent='';
 for(const id of ['previewOriginal','previewEnhanced']){const a=$(id);a.pause();a.removeAttribute('src');a.load()}
 if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('previewSave').removeAttribute('href');$('previewResults').hidden=true;$('previewSummary').textContent='';
}
function validatePreview(q,n){
 const finite=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
 if(q?.samples!==n||!finite(q.rms,0,1.000001)||!finite(q.peak,0,1.000001)||q.frequencyStep!==15.625||!Number.isInteger(q.windows)||q.windows<1||q.windows>32||!Array.isArray(q.waveform)||q.waveform.length!==Math.min(256,n)||q.waveform.some(p=>!Array.isArray(p)||p.length!==2||!finite(p[0],-1,1)||!finite(p[1],-1,1)||p[0]>p[1])||!Array.isArray(q.spectrum)||q.spectrum.length!==513||q.spectrum.some(v=>!finite(v,-120,6)))throw Error('试听分析结果无效');
}
function drawPreview(id,original,enhanced,wave){
 const canvas=$(id),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 if(!ctx)return;ctx.clearRect(0,0,w,h);ctx.fillStyle='#111827';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#64748b';ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
 for(const [values,color] of [[original,'#60a5fa'],[enhanced,'#fb923c']]){
  ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.beginPath();
  for(const [i,v] of values.entries()){
   const x=i*(w-2)/Math.max(1,values.length-1)+1;
   if(wave){ctx.moveTo(x,(1-v[1])*(h-2)/2+1);ctx.lineTo(x,(1-v[0])*(h-2)/2+1)}
   else{const y=(1-Math.max(0,Math.min(1,(v+120)/120)))*(h-2)+1;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
  }ctx.stroke();
 }
}
function drawSpectrogram(id,q){
 const canvas=$(id),ctx=canvas.getContext('2d');if(!ctx)return;
 const source=document.createElement('canvas');source.width=q.columns;source.height=q.rows;
 const sc=source.getContext('2d');if(!sc)return;const img=sc.createImageData(q.columns,q.rows);
 for(let x=0;x<q.columns;x++)for(let k=0;k<q.rows;k++){
  const v=q.pixels[x*q.rows+k]/255,i=((q.rows-1-k)*q.columns+x)*4;
  img.data[i]=Math.round(255*Math.min(1,2*v));img.data[i+1]=Math.round(255*Math.max(0,2*v-1));img.data[i+2]=Math.round(90*(1-v));img.data[i+3]=255;
 }
 sc.putImageData(img,0,0);ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
}
function previewTime(){return previewSeekInfo?Number($('previewSeek').value)/1000*Math.max(0,(previewSeekInfo.samples-1)/16000):0}
function updatePreviewPosition(){if(!previewSeekInfo)return;const t=previewTime();$('previewPosition').textContent='分段内 '+t.toFixed(3)+' 秒；原始 WAV 时间 '+(previewSeekInfo.startMs/1000+t).toFixed(3)+' 秒'}
$('previewSeek').addEventListener('input',updatePreviewPosition);
$('previewSeekApply').addEventListener('click',()=>{
 if(!previewSeekInfo||!previewURL)return;const t=previewTime();
 for(const id of ['previewOriginal','previewEnhanced']){const a=$(id);a.pause();try{a.currentTime=t}catch{batchStatus.textContent='试听音轨尚未准备，请先加载音频后再定位。';return}}
 updatePreviewPosition();
});
$('previewRun').addEventListener('click',()=>{
 if(active||batchBusy||!batchWorker||!batchURL||!batchSelected())return;previewRelease();previewPending=true;batchControls(true);batchStatus.textContent='正在计算真实波形和频谱…';batchWatch(30000);
 try{batchWorker.postMessage({type:'preview',index:Number(batchSelect.value),mode:$('previewMode').value})}catch(e){batchReset('试听失败：'+String(e?.message||e).slice(0,200))}
});
$('previewMode').addEventListener('change',()=>{if(!batchBusy)previewRelease()});
for(const [a,b] of [['previewOriginal','previewEnhanced'],['previewEnhanced','previewOriginal']])$(a).addEventListener('play',()=>$(b).pause());
fields();check();batchControls(false);

