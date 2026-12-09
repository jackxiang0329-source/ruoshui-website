import {ASR_PREFIX,ASR_VERSION,ASR_MODEL,ASR_LANGUAGES} from './media-asr-contract.js';
import {prepareSpeechForAsr,planSpeechSegments,validateSpeechPlan,exportSpeechSegment,SPEECH_RATE,SPEECH_PREPROCESS_MODES} from './media-speech-audio.js';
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
function configureRuntime(runtime){
 const {env,pipeline}=runtime;
 if(env?.version!==ASR_VERSION||typeof pipeline!=='function'||!env.backends?.onnx?.wasm)throw Error('语音引擎版本或接口不符');
 env.allowRemoteModels=false;env.allowLocalModels=true;env.localModelPath=ASR_PREFIX+'models/';env.useBrowserCache=false;env.useFSCache=false;env.useCustomCache=false;
 env.backends.onnx.wasm.wasmPaths=ASR_PREFIX+'runtime/';env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
 return pipeline;
}
const modelOptions={device:'wasm',dtype:'q8',local_files_only:true};
function inferenceOptions(language){return {task:'transcribe',...(language==='auto'?{}:{language}),return_timestamps:true,chunk_length_s:30,stride_length_s:5}}
export async function runLocalAsr(runtime,wav,language,stage=()=>{},mode='standard'){
 if(!ASR_LANGUAGES.includes(language))throw Error('不支持的语音语言');
 const {audio,warnings,enhancement}=prepareSpeechForAsr(wav,mode),pipeline=configureRuntime(runtime);
 stage('loading');let model;
 try{
  model=await pipeline('automatic-speech-recognition',ASR_MODEL,{...modelOptions});
  stage('inference');const result=await model(audio,inferenceOptions(language));
  const transcript=transcriptSrt(result,audio.length);
  return {...transcript,warnings:[...warnings,...transcript.warnings],...(enhancement?{enhancement}: {})};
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

// 长录音连续推理：使用无重叠分段，单模型串行复用；任一非恒定段失败则整次失败。
export async function runBatchAsr(runtime,wav,language,target=120,stage=()=>{},mode='standard',retry=false,resume=[],checkpoint=()=>{}){
 if(!ASR_LANGUAGES.includes(language))throw Error('不支持的语音语言');
 if(typeof retry!=='boolean')throw Error('无效重试选项');
 if(!SPEECH_PREPROCESS_MODES.includes(mode))throw Error('未知音频预处理模式');
 stage('planning');
 const plan=validateSpeechPlan(planSpeechSegments(wav,target),target);
 if(!Array.isArray(resume)||resume.length>plan.segments.length||typeof checkpoint!=='function')throw Error('断点分段数无效');
 const records=[];
 const cues=[],warnings=new Set(),total=plan.segments.length;let model,skipped=0,encodedBytes=0,retries=0;
 const quality={samples:0,beforeSq:0,afterSq:0,beforePeak:0,afterPeak:0,attenuatedFrames:0,gateSegments:0};
 try{
  for(const [i,s] of plan.segments.entries()){
   stage('segment',{index:i+1,total});
   const saved=i<resume.length?resume[i]:null;
   if(i<resume.length&&(!saved||saved.index!==i||saved.startSample!==s.startSample||saved.endSample!==s.endSample||typeof saved.skipped!=='boolean'))throw Error('断点分段边界不匹配');
   let prepared;
   try{prepared=prepareSpeechForAsr(exportSpeechSegment(wav,s),mode)}
   catch(e){if(e?.code!=='SPEECH_CONSTANT')throw e;if(saved&&(!saved.skipped||saved.srt!==null||!Array.isArray(saved.warnings)||saved.warnings.length))throw Error('断点静音记录无效');skipped++;warnings.add('第 '+(i+1)+' 段为恒定或近恒定信号，未执行识别');records.push({index:i,startSample:s.startSample,endSample:s.endSample,skipped:true,srt:null,warnings:[]});if(saved)stage('resumed',{index:i+1,total});if(i+1>=resume.length)await checkpoint(records);continue}
   if(saved?.skipped)throw Error('断点不可跳过非恒定音频');
   if(prepared.enhancement){const q=prepared.enhancement;quality.samples+=q.samples;quality.beforeSq+=q.beforeRms**2*q.samples;quality.afterSq+=q.afterRms**2*q.samples;quality.beforePeak=Math.max(quality.beforePeak,q.beforePeak);quality.afterPeak=Math.max(quality.afterPeak,q.afterPeak);quality.attenuatedFrames+=q.attenuatedFrames;if(q.gateApplied)quality.gateSegments++}
   let result;
   if(saved){
    if(typeof saved.srt!=='string'||saved.srt.length>SUBTITLE_LIMIT||!Array.isArray(saved.warnings)||saved.warnings.length>32||saved.warnings.some(w=>typeof w!=='string'||w.length>300))throw Error('断点字幕结构无效');
    const p=parseSubtitles(saved.srt),duration=Math.round(prepared.audio.length/16);
    if(p.format!=='srt'||!p.cues.length||p.cues.some((c,j)=>c.end>duration||(j>0&&c.start<p.cues[j-1].start))||exportSubtitles(p.cues,'srt')!==saved.srt)throw Error('断点字幕时间轴无效');
    result={srt:saved.srt,warnings:saved.warnings};stage('resumed',{index:i+1,total});
   }else{
   if(!model){const pipeline=configureRuntime(runtime);stage('loading');model=await pipeline('automatic-speech-recognition',ASR_MODEL,{...modelOptions})}
   stage('inference',{index:i+1,total});
   let raw;
   try{raw=await model(prepared.audio,inferenceOptions(language))}
   catch(e){
    // 仅重试调用抛错；不重试非法字幕、预处理错误、加载失败或释放失败。
    if(!retry||retries>=3)throw e;
    retries++;stage('retry',{index:i+1,total,attempt:1});
    const failed=model;model=null;await failed?.dispose?.();
    const pipeline=configureRuntime(runtime);stage('loading');
    model=await pipeline('automatic-speech-recognition',ASR_MODEL,{...modelOptions});
    stage('inference',{index:i+1,total});raw=await model(prepared.audio,inferenceOptions(language));
    warnings.add('第 '+(i+1)+' 段推理失败后重新加载模型，重试成功');
   }
   result=transcriptSrt(raw,prepared.audio.length);
   }
   records.push({index:i,startSample:s.startSample,endSample:s.endSample,skipped:false,srt:result.srt,warnings:result.warnings});
   for(const w of [...prepared.warnings,...result.warnings])warnings.add('第 '+(i+1)+' 段：'+w);
   for(const cue of parseSubtitles(result.srt).cues){
    const c={...cue,start:cue.start+s.startMs,end:cue.end+s.startMs};
    encodedBytes+=new TextEncoder().encode(c.text).length+64;
    if(cues.length>=MAX_CUES||encodedBytes>SUBTITLE_LIMIT)throw Error('合并字幕超出资源上限');
    if(cues.length&&c.start<cues.at(-1).start)throw Error('合并字幕时间逆序');
    cues.push(c);
   }
   if(i+1>=resume.length)await checkpoint(records);
  }
  if(!cues.length)throw Error('长音频未获得可导出的字幕');
  const srt=exportSubtitles(cues,'srt'),parsed=parseSubtitles(srt);
  if(JSON.stringify(parsed.cues)!==JSON.stringify(cues))throw Error('合并字幕无法无歧义解析');
  for(const w of parsed.warnings)warnings.add(w);
  const enhancement=quality.samples?{samples:quality.samples,beforeRms:Math.sqrt(quality.beforeSq/quality.samples),afterRms:Math.sqrt(quality.afterSq/quality.samples),beforePeak:quality.beforePeak,afterPeak:quality.afterPeak,attenuatedFrames:quality.attenuatedFrames,gateApplied:quality.gateSegments>0}:null;
  return {srt,count:cues.length,warnings:[...warnings],segments:total,skipped,samples:plan.samples,...(retry?{retries}:{}),...(resume.length?{resumed:resume.length}:{}),...(enhancement?{enhancement}:{})};
 }finally{await model?.dispose?.()}
}
