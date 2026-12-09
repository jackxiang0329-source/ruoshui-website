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
