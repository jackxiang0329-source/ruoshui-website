import {ASR_PREFIX,ASR_MAX_WAV,ASR_LANGUAGES} from './media-asr-contract.js';
import {runLocalAsr} from './media-asr-core.js';
let started=false;
self.onmessage=async({data})=>{
 if(started)return;started=true;
 try{
  if(data?.type!=='start'||!(data.wav instanceof ArrayBuffer)||data.wav.byteLength>ASR_MAX_WAV||!ASR_LANGUAGES.includes(data.language))throw Error('无效转写请求');
  const runtime=await import(ASR_PREFIX+'runtime/transformers.web.js');
  const result=await runLocalAsr(runtime,new Uint8Array(data.wav),data.language,stage=>self.postMessage({type:'stage',stage}));
  self.postMessage({type:'result',result});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e).slice(0,300)})}
};
