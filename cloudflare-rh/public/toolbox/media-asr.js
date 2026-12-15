import {ASR_PREFIX,ASR_MAX_WAV,ASR_LANGUAGES,validAsrManifest} from './media-asr-contract.js';
import {sourceOffsetMs,restoreSourceTimeline} from './media-asr-core.js';
import {inspectSpeechWav,SPEECH_BATCH_MAX_BYTES,SPEECH_BATCH_MAX_SECONDS,SPEECH_RATE,SPEECH_PREPROCESS_MODES} from './media-speech-audio.js';
import {parseSubtitles,SUBTITLE_LIMIT} from './media-subtitles-core.js';
import {CHECKPOINT_MAX_BYTES} from './media-asr-checkpoint.js';
const $=id=>document.getElementById(id),run=$('run'),cancel=$('cancel'),status=$('status'),save=$('save'),preview=$('preview');
let epoch=0,active=null,link=null,checkpointLink=null;
function controls(){run.disabled=!!active;cancel.disabled=!active}
function releaseCheckpoint(){if(checkpointLink)URL.revokeObjectURL(checkpointLink);checkpointLink=null;$('checkpointSave').hidden=true;$('checkpointSave').removeAttribute('href');$('checkpointStatus').textContent=''}
function release(){if(link)URL.revokeObjectURL(link);link=null;save.hidden=true;save.removeAttribute('href');preview.value='';$('enhancementReport').hidden=true;$('enhancementReport').textContent='';$('batchProgress').hidden=true;$('batchProgress').removeAttribute('value')}
function stop(message){epoch++;const job=active;active=null;if(job){clearTimeout(job.timer);job.abort.abort();job.worker?.terminate()}controls();$('batchProgress').hidden=true;status.textContent=message}
async function start(){
 if(active)return;release();releaseCheckpoint();const file=$('file').files[0],language=$('language').value,batch=$('batchMode').checked,target=Number($('batchTarget').value),mode=$('preprocessMode').value||'standard',retry=batch&&$('batchRetry').checked,checkpoint=batch&&$('checkpointEnabled').checked,checkpointFile=checkpoint?$('checkpointFile').files[0]??null:null;
 if(!file||!/\.wav$/i.test(file.name)||file.size<44||file.size>(batch?SPEECH_BATCH_MAX_BYTES:ASR_MAX_WAV)||!ASR_LANGUAGES.includes(language)){status.textContent=batch?'请选择不超过 32 MiB 的标准长 PCM WAV。':'请选择转写专用 WAV（16 kHz 单声道 PCM，最多 120 秒）。';return}
 if(!SPEECH_PREPROCESS_MODES.includes(mode)){status.textContent='未知音频预处理模式';return}
 if(batch&&(!Number.isInteger(target)||target<10||target>120)){status.textContent='目标分段长度须为 10–120 整秒';return}
 if(checkpointFile&&(checkpointFile.size<1||checkpointFile.size>CHECKPOINT_MAX_BYTES)){status.textContent='断点文件大小无效（最多 8 MiB）';return}
 if(!$('consent').checked){status.textContent='请确认下载本地模型资源及设备负担说明。';return}
 let offset;try{offset=sourceOffsetMs($('sourceOffset').value)}catch(e){status.textContent=e.message;return}
 const id=++epoch,job={abort:new AbortController(),worker:null,timer:null};active=job;controls();status.textContent='检查本站模型资源…';
 job.timer=setTimeout(()=>{if(id===epoch)stop('转写超时，任务已终止。')},batch?3600000:900000);
 try{
  const response=await fetch(ASR_PREFIX+'manifest.json',{cache:'no-store',signal:AbortSignal.any([job.abort.signal,AbortSignal.timeout(10000)])});
  if(id!==epoch)return;if(!response.ok||!validAsrManifest(await response.json()))throw Error('管理员尚未启用或模型资源不完整');if(id!==epoch)return;
  const wav=batch?null:await file.arrayBuffer();if(id!==epoch)return;const info=batch?null:inspectSpeechWav(new Uint8Array(wav));
  if(batch){$('batchProgress').hidden=false;$('batchProgress').removeAttribute('value')}
  const worker=new Worker('/toolbox/media-asr-worker.js',{type:'module'});job.worker=worker;
  worker.onmessage=({data})=>{
   if(id!==epoch)return;
   if(data?.type==='stage'){
    if(batch&&['segment','inference','retry','resumed'].includes(data.stage)){if(!Number.isInteger(data.index)||!Number.isInteger(data.total)||data.index<1||data.index>data.total||data.total>130){stop('转写进度无效');return}$('batchProgress').max=data.total;$('batchProgress').value=data.index-1;status.textContent='第 '+data.index+' / '+data.total+' 段：'+(data.stage==='segment'?'预处理':data.stage==='retry'?'重建模型并重试':data.stage==='resumed'?'已复用断点字幕':'正在本机识别');return}
    status.textContent=data.stage==='hashing'?'正在校验完整音频及断点身份…':data.stage==='planning'?'正在规划长音频分段…':data.stage==='loading'?'加载本地模型与引擎…':'正在本机识别，请勿关闭页面…';return
   }
   if(data?.type==='checkpoint'){
    if(!checkpoint||typeof data.text!=='string'||data.text.length>CHECKPOINT_MAX_BYTES||!Number.isInteger(data.completed)||data.completed<1||data.completed>130){stop('断点快照无效');return}
    const blob=new Blob([data.text],{type:'application/json'});if(blob.size>CHECKPOINT_MAX_BYTES){stop('断点超过大小上限');return}
    releaseCheckpoint();checkpointLink=URL.createObjectURL(blob);$('checkpointSave').href=checkpointLink;$('checkpointSave').download='rhmath-transcript-checkpoint.json';$('checkpointSave').hidden=false;$('checkpointStatus').textContent=' 已完成 '+data.completed+' 段，可手动保存断点。';return
   }
   if(data?.type==='error'){stop('转写失败：'+String(data.message).slice(0,300));return}
   try{
    if(data?.type!=='result'||typeof data.result?.srt!=='string'||data.result.srt.length>SUBTITLE_LIMIT||!Array.isArray(data.result.warnings))throw Error('识别结果格式无效');
    const r=data.result,p=parseSubtitles(r.srt);if(p.format!=='srt'||p.cues.length!==r.count||r.warnings.some(w=>typeof w!=='string'))throw Error('识别字幕校验失败');
    if(batch&&(!Number.isSafeInteger(r.samples)||r.samples<1||r.samples>SPEECH_BATCH_MAX_SECONDS*SPEECH_RATE||r.samples*2+44>file.size||!Number.isInteger(r.segments)||r.segments<1||r.segments>130||!Number.isInteger(r.skipped)||r.skipped<0||r.skipped>=r.segments))throw Error('连续转写统计无效');
    if(batch&&retry&&(!Number.isInteger(r.retries)||r.retries<0||r.retries>3||r.retries>r.segments-r.skipped))throw Error('重试统计无效');
    if(r.resumed!==undefined&&(!checkpoint||!checkpointFile||!Number.isInteger(r.resumed)||r.resumed<1||r.resumed>r.segments))throw Error('断点恢复统计无效');
    const duration=Math.round((batch?r.samples:info.samples)/16);
    if(p.cues.some((c,i)=>c.end>duration||(i>0&&c.start<p.cues[i-1].start)))throw Error('识别字幕超出输入时间轴');
    const q=r.enhancement;
    if(mode!=='standard'){
     if(!q||!Number.isSafeInteger(q.samples)||q.samples<1||q.samples>(batch?r.samples:info.samples)||!['beforeRms','afterRms','beforePeak','afterPeak'].every(k=>Number.isFinite(q[k])&&q[k]>=0&&q[k]<=1.000001)||!Number.isInteger(q.attenuatedFrames)||q.attenuatedFrames<0||q.attenuatedFrames>Math.ceil(q.samples/320)+130||typeof q.gateApplied!=='boolean')throw Error('音频增强报告无效');
     const db=x=>x>0?(20*Math.log10(x)).toFixed(1)+' dBFS':'−∞ dBFS';
     $('enhancementReport').textContent='传统增强电平（已处理样本）：RMS '+db(q.beforeRms)+' → '+db(q.afterRms)+'；峰值 '+db(q.beforePeak)+' → '+db(q.afterPeak)+'；'+(q.gateApplied?'启用低能量衰减':'未启用低能量衰减')+'。电平变化不等于信噪比或识别准确率提升。';
     $('enhancementReport').hidden=false;
    }
    const shifted=restoreSourceTimeline(r.srt,offset);
    link=URL.createObjectURL(new Blob([shifted],{type:'application/x-subrip;charset=utf-8'}));preview.value=shifted;save.href=link;save.download='rhmath-transcript.srt';save.hidden=false;
    stop('转写完成：'+r.count+' 条；'+(batch?'共 '+r.segments+' 段，跳过恒定段 '+r.skipped+' 段；':'')+(r.resumed?'复用 '+r.resumed+' 段；':'')+(retry?'重试 '+r.retries+' 次；':'')+'原媒体时间偏移 '+(offset/1000).toFixed(3)+' 秒；请人工核对识别结果。'+(r.warnings.length?' '+r.warnings.join('；'):''));
   }catch(e){release();stop('转写失败：'+e.message)}
  };worker.onerror=()=>{if(id===epoch)stop('本地模型 Worker 加载或执行失败。')};worker.onmessageerror=()=>{if(id===epoch)stop('本地模型返回无效消息。')};
  status.textContent='初始化本地模型 Worker…';if(batch)worker.postMessage({type:'batch',file,language,target,mode,retry,checkpoint,checkpointFile});else worker.postMessage({type:'start',wav,language,mode},[wav]);
 }catch(e){if(id===epoch)stop('转写未完成：'+String(e?.message||e).slice(0,300))}
}
$('form').addEventListener('submit',e=>{e.preventDefault();start()});cancel.addEventListener('click',()=>stop('已取消转写'));
for(const id of ['file','language','consent','sourceOffset','batchMode','batchTarget','preprocessMode','batchRetry','checkpointEnabled','checkpointFile'])$(id).addEventListener('change',()=>{stop('');release();releaseCheckpoint();batchFields()});
function batchFields(){$('batchTargetField').hidden=!$('batchMode').checked;$('batchTarget').disabled=!$('batchMode').checked;$('batchRetryField').hidden=!$('batchMode').checked;$('batchRetry').disabled=!$('batchMode').checked;$('checkpointFields').hidden=!$('batchMode').checked;$('checkpointEnabled').disabled=!$('batchMode').checked;$('checkpointFile').disabled=!$('batchMode').checked||!$('checkpointEnabled').checked}
$('clear').addEventListener('click',()=>{stop('');release();releaseCheckpoint();$('form').reset();batchFields()});addEventListener('pagehide',()=>{stop('');release();releaseCheckpoint()});controls();batchFields();
