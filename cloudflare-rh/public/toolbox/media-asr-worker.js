import {ASR_PREFIX,ASR_MAX_WAV,ASR_LANGUAGES} from './media-asr-contract.js';
import {SPEECH_BATCH_MAX_BYTES,SPEECH_PREPROCESS_MODES} from './media-speech-audio.js';
import {runLocalAsr,runBatchAsr} from './media-asr-core.js';
import {CHECKPOINT_MAX_BYTES,checkpointIdentity,decodeCheckpoint,encodeCheckpoint} from './media-asr-checkpoint.js';
let started=false;
self.onmessage=async({data})=>{
 if(started)return;started=true;
 try{
  const batch=data?.type==='batch';
  if((!batch&&data?.type!=='start')||!ASR_LANGUAGES.includes(data.language))throw Error('无效转写请求');
  if(batch?(!(data.file instanceof Blob)||data.file.size<44||data.file.size>SPEECH_BATCH_MAX_BYTES||!Number.isInteger(data.target)||data.target<10||data.target>120):(!(data.wav instanceof ArrayBuffer)||data.wav.byteLength>ASR_MAX_WAV))throw Error('无效转写请求');
  const mode=data.mode??'standard';if(!SPEECH_PREPROCESS_MODES.includes(mode))throw Error('未知音频预处理模式');
  const retry=data.retry??false;if(typeof retry!=='boolean'||(!batch&&retry))throw Error('无效重试选项');
  const wav=new Uint8Array(batch?await data.file.arrayBuffer():data.wav);
  const keep=data.checkpoint??false,checkpointFile=data.checkpointFile??null;
  if(typeof keep!=='boolean'||(!batch&&keep)||(checkpointFile!==null&&(!keep||!(checkpointFile instanceof Blob)||checkpointFile.size<1||checkpointFile.size>CHECKPOINT_MAX_BYTES)))throw Error('无效断点选项');
  let identity=null,resume=[];
  if(keep){self.postMessage({type:'stage',stage:'hashing'});identity=await checkpointIdentity(wav,data.language,data.target,mode);if(checkpointFile)resume=decodeCheckpoint(await checkpointFile.text(),identity)}
  const runtime=await import(ASR_PREFIX+'runtime/transformers.web.js');
  const stage=(stage,detail)=>self.postMessage({type:'stage',stage,...detail});
  const result=batch?await runBatchAsr(runtime,wav,data.language,data.target,stage,mode,retry,resume,keep?records=>self.postMessage({type:'checkpoint',text:encodeCheckpoint(identity,records),completed:records.length}):()=>{}):await runLocalAsr(runtime,wav,data.language,stage,mode);
  self.postMessage({type:'result',result});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e).slice(0,300)})}
};
