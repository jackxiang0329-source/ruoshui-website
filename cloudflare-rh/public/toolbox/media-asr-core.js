import {ASR_PREFIX,ASR_VERSION,ASR_MODEL,ASR_LANGUAGES} from './media-asr-contract.js';
import {prepareSpeechAudio} from './media-speech-audio.js';
import {exportSubtitles,parseSubtitles,SUBTITLE_LIMIT,MAX_CUES} from './media-subtitles-core.js';
export function transcriptSrt(result,samples){
 if(!Number.isInteger(samples)||samples<1||samples>16000*120)throw Error('无效音频样本数');
 const duration=Math.round(samples/16),chunks=result?.chunks;
 if(!Array.isArray(chunks)||!chunks.length||chunks.length>MAX_CUES)throw Error('未获得有效的带时间轴语音识别结果');
 const cues=[];let estimatedEnd=false,clippedEnd=false,bytes=0,lastStart=-1;
 for(const [i,c] of chunks.entries()){
  if(typeof c?.text!=='string'||c.text.length>SUBTITLE_LIMIT||!Array.isArray(c.timestamp)||c.timestamp.length!==2)throw Error('模型输出结构无效');
  const text=c.text.replace(/\r\n?/g,'\n').replace(/\n[ \t]*\n+/g,'\n').trim();if(!text)continue;
  if(text.includes('\0')||text.includes('-->'))throw Error('模型正文包含非法字幕分隔符');
  bytes+=new TextEncoder().encode(text).length+64;if(bytes>SUBTITLE_LIMIT)throw Error('识别字幕超过 1 MiB');
  const [a,b]=c.timestamp;
  if(!Number.isFinite(a)||a<0||a>samples/16000)throw Error('模型字幕起点无效');
  const start=Math.round(a*1000);let end;
  if(b===null&&i===chunks.length-1){end=duration;estimatedEnd=true}
  else {if(!Number.isFinite(b)||b<=a||b*1000>duration+100)throw Error('模型字幕终点无效或超出音频时长');end=Math.round(b*1000);if(end>duration){end=duration;clippedEnd=true}}
  if(start<lastStart||end<=start||end>duration)throw Error('识别时间轴逆序或时长无效');lastStart=start;cues.push({start,end,text});
 }
 if(!cues.length)throw Error('未识别到可导出的字幕');
 const srt=exportSubtitles(cues,'srt'),parsed=parseSubtitles(srt);
 if(JSON.stringify(parsed.cues)!==JSON.stringify(cues))throw Error('识别结果无法无歧义重新解析');
 return {srt,count:cues.length,warnings:[...parsed.warnings,...(estimatedEnd?['最后一条缺少终点，使用音频结束时间估计']:[]),...(clippedEnd?['末端时间已裁到音频长度']:[])]};
}
// 真实库由固定同源路径加载；可注入模块仅供单元回归验证配置/契约。
export async function runLocalAsr(runtime,wav,language,stage=()=>{}){
 if(!ASR_LANGUAGES.includes(language))throw Error('不支持的语音语言');
 const {audio,warnings}=prepareSpeechAudio(wav),{env,pipeline}=runtime;
 if(env?.version!==ASR_VERSION||typeof pipeline!=='function'||!env.backends?.onnx?.wasm)throw Error('语音引擎版本或接口不符');
 env.allowRemoteModels=false;env.allowLocalModels=true;env.localModelPath=ASR_PREFIX+'models/';env.useBrowserCache=false;env.useFSCache=false;env.useCustomCache=false;
 env.backends.onnx.wasm.wasmPaths=ASR_PREFIX+'runtime/';env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
 stage('loading');let model;
 try{
  model=await pipeline('automatic-speech-recognition',ASR_MODEL,{device:'wasm',dtype:'q8',local_files_only:true});
  stage('inference');const result=await model(audio,{task:'transcribe',...(language==='auto'?{}:{language}),return_timestamps:true,chunk_length_s:30,stride_length_s:5});
  const transcript=transcriptSrt(result,audio.length);
  return {...transcript,warnings:[...warnings,...transcript.warnings]};
 }finally{await model?.dispose?.()}
}

// 分段时间轴恢复；先校验局部模型字幕，再按用户明确填写的原媒体起点平移。
export function sourceOffsetMs(value){
 if(typeof value!=='string'||!/^\d{1,5}(?:\.\d{1,3})?$/.test(value))throw Error('原媒体起点须为 0–86400 秒，最多三位小数');
 const n=Number(value);if(n>86400)throw Error('原媒体起点超出 86400 秒');return Math.round(n*1000);
}
export function restoreSourceTimeline(srt,offsetMs){
 if(!Number.isSafeInteger(offsetMs)||offsetMs<0||offsetMs>86400000)throw Error('原媒体起点无效');
 const p=parseSubtitles(srt);if(p.format!=='srt')throw Error('仅支持 SRT 时间轴恢复');
 if(!offsetMs)return srt;
 const cues=p.cues.map(c=>({...c,start:c.start+offsetMs,end:c.end+offsetMs}));
 const shifted=exportSubtitles(cues,'srt');
 if(JSON.stringify(parseSubtitles(shifted).cues)!==JSON.stringify(cues))throw Error('偏移后的字幕无法无歧义解析');
 return shifted;
}
