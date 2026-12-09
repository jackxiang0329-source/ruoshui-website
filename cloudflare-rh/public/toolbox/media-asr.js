import {ASR_PREFIX,ASR_MAX_WAV,ASR_LANGUAGES,validAsrManifest} from './media-asr-contract.js';
import {sourceOffsetMs,restoreSourceTimeline} from './media-asr-core.js';
import {inspectSpeechWav} from './media-speech-audio.js';
import {parseSubtitles,SUBTITLE_LIMIT} from './media-subtitles-core.js';
const $=id=>document.getElementById(id),run=$('run'),cancel=$('cancel'),status=$('status'),save=$('save'),preview=$('preview');
let epoch=0,active=null,link=null;
function controls(){run.disabled=!!active;cancel.disabled=!active}
function release(){if(link)URL.revokeObjectURL(link);link=null;save.hidden=true;save.removeAttribute('href');preview.value=''}
function stop(message){epoch++;const job=active;active=null;if(job){clearTimeout(job.timer);job.abort.abort();job.worker?.terminate()}controls();status.textContent=message}
async function start(){
 if(active)return;release();const file=$('file').files[0],language=$('language').value;
 if(!file||!/\.wav$/i.test(file.name)||file.size<44||file.size>ASR_MAX_WAV||!ASR_LANGUAGES.includes(language)){status.textContent='请选择转写专用 WAV（16 kHz 单声道 PCM，最多 120 秒）。';return}
 if(!$('consent').checked){status.textContent='请确认下载本地模型资源及设备负担说明。';return}
 let offset;try{offset=sourceOffsetMs($('sourceOffset').value)}catch(e){status.textContent=e.message;return}
 const id=++epoch,job={abort:new AbortController(),worker:null,timer:null};active=job;controls();status.textContent='检查本站模型资源…';
 job.timer=setTimeout(()=>{if(id===epoch)stop('转写超时，任务已终止。')},900000);
 try{
  const response=await fetch(ASR_PREFIX+'manifest.json',{cache:'no-store',signal:AbortSignal.any([job.abort.signal,AbortSignal.timeout(10000)])});
  if(id!==epoch)return;if(!response.ok||!validAsrManifest(await response.json()))throw Error('管理员尚未启用或模型资源不完整');if(id!==epoch)return;
  const wav=await file.arrayBuffer();if(id!==epoch)return;inspectSpeechWav(new Uint8Array(wav));
  const worker=new Worker('/toolbox/media-asr-worker.js',{type:'module'});job.worker=worker;
  worker.onmessage=({data})=>{
   if(id!==epoch)return;
   if(data?.type==='stage'){status.textContent=data.stage==='loading'?'加载本地模型与引擎…':'正在本机识别，请勿关闭页面…';return}
   if(data?.type==='error'){stop('转写失败：'+String(data.message).slice(0,300));return}
   try{
    if(data?.type!=='result'||typeof data.result?.srt!=='string'||data.result.srt.length>SUBTITLE_LIMIT||!Array.isArray(data.result.warnings))throw Error('识别结果格式无效');
    const r=data.result,p=parseSubtitles(r.srt);if(p.format!=='srt'||p.cues.length!==r.count||r.warnings.some(w=>typeof w!=='string'))throw Error('识别字幕校验失败');
    const shifted=restoreSourceTimeline(r.srt,offset);
    link=URL.createObjectURL(new Blob([shifted],{type:'application/x-subrip;charset=utf-8'}));preview.value=shifted;save.href=link;save.download='rhmath-transcript.srt';save.hidden=false;
    stop('转写完成：'+r.count+' 条；原媒体时间偏移 '+(offset/1000).toFixed(3)+' 秒；请人工核对识别结果。'+(r.warnings.length?' '+r.warnings.join('；'):''));
   }catch(e){release();stop('转写失败：'+e.message)}
  };worker.onerror=()=>{if(id===epoch)stop('本地模型 Worker 加载或执行失败。')};worker.onmessageerror=()=>{if(id===epoch)stop('本地模型返回无效消息。')};
  status.textContent='初始化本地模型 Worker…';worker.postMessage({type:'start',wav,language},[wav]);
 }catch(e){if(id===epoch)stop('转写未完成：'+String(e?.message||e).slice(0,300))}
}
$('form').addEventListener('submit',e=>{e.preventDefault();start()});cancel.addEventListener('click',()=>stop('已取消转写'));
for(const id of ['file','language','consent','sourceOffset'])$(id).addEventListener('change',()=>{stop('');release()});
$('clear').addEventListener('click',()=>{stop('');release();$('form').reset()});addEventListener('pagehide',()=>{stop('');release()});controls();
