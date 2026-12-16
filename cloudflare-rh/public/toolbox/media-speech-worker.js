import {planSpeechSegments,validateSpeechPlan,exportSpeechSegment,compareSpeechPreview,SPEECH_BATCH_MAX_BYTES} from './media-speech-audio.js';
// 每个 Worker 只接受一个源文件，持有唯一 PCM 缓冲区；导出结果使用 Transferable。
let bytes=null,segments=null,started=false,busy=false;
self.onmessage=async({data})=>{
 if(busy)return;
 busy=true;
 try{
  if(data?.type==='plan'){
   if(started)throw Error('请创建新的分段任务');started=true;
   const file=data.file,target=data.target;
   if(!(file instanceof Blob)||file.size<44||file.size>SPEECH_BATCH_MAX_BYTES||!Number.isInteger(target)||target<10||target>120)throw Error('无效长 WAV 分段请求');
   bytes=new Uint8Array(await file.arrayBuffer());
   const plan=validateSpeechPlan(planSpeechSegments(bytes,target,percent=>self.postMessage({type:'progress',percent})),target);
   segments=plan.segments;self.postMessage({type:'plan',plan});
  }else if(data?.type==='export'){
   const index=data.index;
   if(!bytes||!segments||!Number.isInteger(index)||index<0||index>=segments.length)throw Error('无效分段序号');
   const result=exportSpeechSegment(bytes,segments[index]);
   self.postMessage({type:'export',index,wav:result.buffer},[result.buffer]);
  }else if(data?.type==='preview'){
   const index=data.index;
   if(!bytes||!segments||!Number.isInteger(index)||index<0||index>=segments.length)throw Error('无效分段序号');
   try{const r=compareSpeechPreview(exportSpeechSegment(bytes,segments[index]),data.mode??'enhanced');self.postMessage({type:'preview',index,original:r.original,enhanced:r.enhanced,warnings:r.warnings,originalSpectrogram:r.originalSpectrogram,enhancedSpectrogram:r.enhancedSpectrogram,wav:r.wav.buffer},[r.wav.buffer,r.originalSpectrogram.pixels.buffer,r.enhancedSpectrogram.pixels.buffer])}
   catch(e){self.postMessage({type:'preview-error',index,message:String(e?.message||e).slice(0,200)})}
  }else throw Error('未知分段请求');
 }catch(e){bytes=null;segments=null;self.postMessage({type:'error',message:String(e?.message||e).slice(0,200)})}
 finally{busy=false}
};
