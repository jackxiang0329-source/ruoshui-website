// 转写输入契约：标准 RIFF/WAVE、16 kHz 单声道有符号 16 位 PCM，最多 120 秒。
export const SPEECH_RATE=16000,SPEECH_MAX_SECONDS=120;
const MAX_PCM=SPEECH_RATE*SPEECH_MAX_SECONDS*2,MAX_WAV=MAX_PCM+65536;
export function inspectSpeechWav(bytes){
 const invalid=()=>{throw Error('转写音频不是完整的 16 kHz 单声道 PCM WAV，或超出 120 秒上限')};
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<44||bytes.byteLength>MAX_WAV)invalid();
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 if(!tag(0,'RIFF')||!tag(8,'WAVE')||v.getUint32(4,true)!==bytes.byteLength-8)invalid();
 let fmt=false,dataOffset=-1,dataBytes=0,pos=12,chunks=0;
 while(pos<bytes.length){
  if(++chunks>1024||pos+8>bytes.length)invalid();
  const len=v.getUint32(pos+4,true),start=pos+8,end=start+len,next=end+(len%2);
  if(next>bytes.length)invalid();
  if(tag(pos,'fmt ')){
   if(fmt||len!==16||v.getUint16(start,true)!==1||v.getUint16(start+2,true)!==1||v.getUint32(start+4,true)!==SPEECH_RATE||v.getUint32(start+8,true)!==SPEECH_RATE*2||v.getUint16(start+12,true)!==2||v.getUint16(start+14,true)!==16)invalid();
   fmt=true;
  }else if(tag(pos,'data')){
   if(!fmt||dataOffset!==-1||len<2||len%2||len>MAX_PCM)invalid();dataOffset=start;dataBytes=len;
  }
  pos=next;
 }
 if(!fmt||dataOffset<0||pos!==bytes.length)invalid();
 return {dataOffset,samples:dataBytes/2,seconds:dataBytes/(SPEECH_RATE*2),sampleRate:SPEECH_RATE};
}
// 供后续本地 ASR 引擎使用；不执行模型推理，也不上传原件。
export function speechFloat32(bytes){
 const info=inspectSpeechWav(bytes),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),pcm=new Float32Array(info.samples);
 for(let i=0;i<pcm.length;i++)pcm[i]=v.getInt16(info.dataOffset+i*2,true)/32768;
 return pcm;
}

// 保守的信号调理：不裁剪、不重采样、不执行语音活动检测；时间轴保持不变。
// 阈值是工程启发式，不能用于判断是否存在人声或推断识别准确率。
export function prepareSpeechAudio(bytes){
 const audio=speechFloat32(bytes),n=audio.length;
 let sum=0,squares=0,peak=0,min=1,max=-1,clipped=0;
 for(const x of audio){
  sum+=x;squares+=x*x;peak=Math.max(peak,Math.abs(x));
  min=Math.min(min,x);max=Math.max(max,x);
  if(x<=-1||x>=32767/32768)clipped++;
 }
 const dc=sum/n,rms=Math.sqrt(Math.max(0,squares/n-dc*dc));
 if(max-min<=1/32768)throw Error('音频为静音或近乎恒定信号，请检查音轨或重新录制');
 const warnings=[];
 if(clipped/n>=0.01)warnings.push('音频存在明显满幅削波，原始失真无法恢复');
 if(rms<0.003)warnings.push('音频交流有效电平很低，可能影响识别');
 const offset=Math.abs(dc)>=0.02?dc:0;
 const centeredPeak=Math.max(Math.abs(min-offset),Math.abs(max-offset));
 let gain=1;
 // 只为较弱且非近静音信号提供最多 4 倍增益；不自动放大近静音噪声。
 if(rms>=0.003&&rms<0.03&&centeredPeak<0.5)gain=Math.min(4,0.03/rms);
 // 直流校正可能产生更大峰值；留出余量，避免引入新的削波。
 if(offset||gain!==1)gain=Math.min(gain,0.98/centeredPeak);
 if(offset||gain!==1){
  for(let i=0;i<n;i++)audio[i]=(audio[i]-offset)*gain;
  if(offset)warnings.push('已校正明显直流偏移');
  if(gain>1)warnings.push('已对低电平音频应用受限增益');
  if(gain<1)warnings.push('已保留峰值余量以避免新增削波');
 }
 return {audio,warnings,metrics:{samples:n,seconds:n/SPEECH_RATE,dc,rms,peak,clippedFraction:clipped/n,gain,offset}};
}
