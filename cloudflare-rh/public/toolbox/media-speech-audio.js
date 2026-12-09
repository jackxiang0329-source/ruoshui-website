// 转写输入契约：标准 RIFF/WAVE、16 kHz 单声道有符号 16 位 PCM，最多 120 秒。
export const SPEECH_RATE=16000,SPEECH_MAX_SECONDS=120;
export const SPEECH_BATCH_MAX_SECONDS=900,SPEECH_BATCH_MAX_BYTES=32*1024*1024;
export function inspectSpeechWav(bytes){return inspectPcmWav(bytes,SPEECH_MAX_SECONDS)}
export function inspectLongSpeechWav(bytes){if(!(bytes instanceof Uint8Array)||bytes.byteLength>SPEECH_BATCH_MAX_BYTES)throw Error('长 WAV 不得超过 32 MiB');return inspectPcmWav(bytes,SPEECH_BATCH_MAX_SECONDS)}
function inspectPcmWav(bytes,maxSeconds){
 const MAX_PCM=SPEECH_RATE*maxSeconds*2,MAX_WAV=MAX_PCM+65536;
 const invalid=()=>{throw Error('转写音频不是完整的 16 kHz 单声道 PCM WAV，或超出 '+maxSeconds+' 秒上限')};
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
 if(max-min<=1/32768){const e=Error('音频为静音或近乎恒定信号，请检查音轨或重新录制');e.code='SPEECH_CONSTANT';throw e}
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

// 长 WAV 仅用于本地分段，不放宽单次 ASR 的 120 秒限制。
// 20 ms 帧交流 RMS 用作低能量切点线索；不是人声识别，不删除静音。
export function planSpeechSegments(bytes,targetSeconds=120,progress=()=>{}){
 if(!Number.isInteger(targetSeconds)||targetSeconds<10||targetSeconds>120)throw Error('目标分段长度须为 10–120 整秒');
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>SPEECH_BATCH_MAX_BYTES)throw Error('长 WAV 不得超过 32 MiB');
 const info=inspectPcmWav(bytes,SPEECH_BATCH_MAX_SECONDS),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const frame=320,frames=Math.ceil(info.samples/frame),energy=new Float32Array(frames);
 let lastProgress=0;progress(0);
 for(let j=0;j<frames;j++){
  const p=Math.floor(j*18/frames)*5;if(p>lastProgress){lastProgress=p;progress(p)}
  const a=j*frame,b=Math.min(a+frame,info.samples);let sum=0,sq=0;
  for(let i=a;i<b;i++){const x=v.getInt16(info.dataOffset+i*2,true)/32768;sum+=x;sq+=x*x}
  energy[j]=Math.sqrt(Math.max(0,sq/(b-a)-(sum/(b-a))**2));
 }
 progress(90);
 const sorted=energy.slice().sort(),floor=sorted[Math.floor((frames-1)*0.2)],threshold=Math.max(0.001,Math.min(0.015,floor*2.5));
 const segments=[];let start=0;const maxSamples=targetSeconds*SPEECH_RATE,search=3*SPEECH_RATE;
 while(start<info.samples){
  const hard=Math.min(start+maxSamples,info.samples);let end=hard,reason=hard===info.samples?'end':'limit';
  if(hard<info.samples){
   // 在硬上限前最多三秒内寻找连续至少 100 ms 的低能量窗口。
   const first=Math.ceil(Math.max(start+frame*5,hard-search)/frame)+2,last=Math.floor(hard/frame)-3;
   let best=Infinity;
   for(let j=first;j<=last;j++){
    let e=0;for(let k=j-2;k<=j+2;k++)e=Math.max(e,energy[k]);
    if(e<=threshold&&(e<best||e===best)){best=e;end=j*frame;reason='quiet'}
   }
  }
  segments.push({startSample:start,endSample:end,startMs:start/16,endMs:end/16,reason});start=end;
 }
 progress(100);
 return {samples:info.samples,seconds:info.seconds,threshold,segments};
}
// 仅导出一个连续样本区间；重新构造标准 WAV，原始字节不变。
export function exportSpeechSegment(bytes,segment){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>SPEECH_BATCH_MAX_BYTES)throw Error('长 WAV 不得超过 32 MiB');
 const info=inspectPcmWav(bytes,SPEECH_BATCH_MAX_SECONDS),a=segment?.startSample,b=segment?.endSample;
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<=a||b>info.samples||a%16!==0||b-a>SPEECH_RATE*SPEECH_MAX_SECONDS)throw Error('分段样本范围无效');
 const out=new Uint8Array(44+2*(b-a)),v=new DataView(out.buffer);
 for(const [p,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<s.length;i++)out[p+i]=s.charCodeAt(i);
 v.setUint32(4,out.length-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,SPEECH_RATE,true);v.setUint32(28,SPEECH_RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,out.length-44,true);
 out.set(bytes.subarray(info.dataOffset+a*2,info.dataOffset+b*2),44);inspectSpeechWav(out);
 return out;
}

// UI 接受的计划必须完整覆盖源样本；不信任越界、乱序或非整毫秒切点。
export function validateSpeechPlan(plan,targetSeconds){
 if(!Number.isInteger(targetSeconds)||targetSeconds<10||targetSeconds>120||!Number.isSafeInteger(plan?.samples)||plan.samples<1||plan.samples>SPEECH_BATCH_MAX_SECONDS*SPEECH_RATE||plan.seconds!==plan.samples/SPEECH_RATE||!Array.isArray(plan.segments)||!plan.segments.length||plan.segments.length>130)throw Error('分段计划无效');
 let cursor=0;
 for(const [i,s] of plan.segments.entries()){
  const final=i===plan.segments.length-1;
  if(s?.startSample!==cursor||!Number.isSafeInteger(s.endSample)||s.endSample<=cursor||s.endSample>plan.samples||s.endSample-cursor>targetSeconds*SPEECH_RATE||s.startMs!==cursor/16||s.endMs!==s.endSample/16||cursor%16||(!final&&(s.endSample%16||!['quiet','limit'].includes(s.reason)))||(final&&s.reason!=='end'))throw Error('分段计划边界无效');
  cursor=s.endSample;
 }
 if(cursor!==plan.samples)throw Error('分段计划未覆盖全部样本');
 return plan;
}

// 可选传统 DSP：80 Hz 二阶 Butterworth 高通与保守低能量衰减。
// 不分离声源、不做神经降噪；不改变采样数，默认不启用。
export const SPEECH_PREPROCESS_MODES=Object.freeze(['standard','enhanced','enhanced50','enhanced60']);
export function enhanceSpeechAudio(input,hum=0){
 if(![0,50,60].includes(hum))throw Error('无效电源频率');
 if(!(input instanceof Float32Array)||!input.length||input.length>SPEECH_RATE*SPEECH_MAX_SECONDS)throw Error('增强音频样本范围无效');
 const n=input.length,out=new Float32Array(n),w=2*Math.PI*80/SPEECH_RATE,c=Math.cos(w),alpha=Math.sin(w)/Math.SQRT2,a0=1+alpha;
 const b0=(1+c)/(2*a0),b1=-(1+c)/a0,b2=b0,a1=-2*c/a0,a2=(1-alpha)/a0;
 let x1=input[0],x2=x1,y1=0,y2=0,preSq=0,postSq=0,prePeak=0,postPeak=0;
 for(let i=0;i<n;i++){
  const x=input[i];if(!Number.isFinite(x)||Math.abs(x)>1)throw Error('增强音频包含非法样本');
  const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
  x2=x1;x1=x;y2=y1;y1=y;out[i]=y;preSq+=x*x;prePeak=Math.max(prePeak,Math.abs(x));
 }
 // 窄带陷波仅按用户指定电源频率启用；抑制基频及前三个谐波，不推断噪声来源。
 if(hum){
  for(let harmonic=1;harmonic<=4;harmonic++){
   const theta=2*Math.PI*hum*harmonic/SPEECH_RATE,cos=Math.cos(theta),a=Math.sin(theta)/40,d=1+a;
   let x1=out[0],x2=x1,y1=x1,y2=x1;
   for(let i=0;i<n;i++){const x=out[i],y=(x-2*cos*x1+x2+2*cos*y1-(1-a)*y2)/d;x2=x1;x1=x;y2=y1;y1=y;out[i]=y}
  }
 }
 const frame=320,frames=Math.floor(n/frame),levels=new Float32Array(frames);
 for(let j=0;j<frames;j++){let q=0;for(let i=j*frame;i<(j+1)*frame;i++)q+=out[i]*out[i];levels[j]=Math.sqrt(q/frame)}
 const sorted=levels.slice().sort(),floor=frames?sorted[Math.floor((frames-1)*.2)]:0,upper=frames?sorted[Math.floor((frames-1)*.8)]:0;
 // 只有存在明显电平差异且背景估计非零时才启动衰减，避免全程弱声被压低。
 const gate=frames>=10&&floor>=.0005&&floor<=.03&&upper>=floor*4;
 let g=1,attenuated=0;
 for(let j=0;j<Math.ceil(n/frame);j++){
  const level=levels[j]??Infinity;
  const target=gate?Math.max(.35,Math.min(1,(level/floor-1)/2)):1;
  if(target<.99)attenuated++;
  for(let i=j*frame;i<Math.min(n,(j+1)*frame);i++){
   g+=(target-g)*(target>g?.025:.005);out[i]*=g;
   postPeak=Math.max(postPeak,Math.abs(out[i]));
  }
 }
 const scale=postPeak>.98?.98/postPeak:1;
 for(let i=0;i<n;i++){out[i]*=scale;postSq+=out[i]*out[i]}
 return {audio:out,metrics:{samples:n,beforeRms:Math.sqrt(preSq/n),afterRms:Math.sqrt(postSq/n),beforePeak:prePeak,afterPeak:postPeak*scale,noiseFloor:floor,gateApplied:gate,attenuatedFrames:attenuated},warnings:['已启用传统 80 Hz 高通；非神经网络降噪',...(hum?['已启用 '+hum+' Hz 电源嗡声及前三个谐波陷波；可能影响同频语音']:[]),...(gate?['已对低能量区间应用平滑衰减，可能影响弱声']:['未检测到足够电平差异，未启用低能量衰减']),...(scale<1?['增强音频已限制峰值']:[])]};
}
export function prepareSpeechForAsr(bytes,mode='standard'){
 if(!SPEECH_PREPROCESS_MODES.includes(mode))throw Error('未知音频预处理模式');
 const prepared=prepareSpeechAudio(bytes);
 if(mode==='standard')return prepared;
 const enhanced=enhanceSpeechAudio(prepared.audio,mode==='enhanced50'?50:mode==='enhanced60'?60:0);
 return {...prepared,audio:enhanced.audio,warnings:[...prepared.warnings,...enhanced.warnings],enhancement:enhanced.metrics};
}

// 峰值包络与跨全段均匀抽取的 Hann 窗频谱；固定输出规模，保留真实音频数据特征。
export function speechPreviewAnalysis(audio){
 if(!(audio instanceof Float32Array)||!audio.length||audio.length>SPEECH_RATE*SPEECH_MAX_SECONDS)throw Error('预览样本范围无效');
 const n=audio.length,bins=Math.min(256,n),waveform=[];let sq=0,peak=0;
 for(let j=0;j<bins;j++){let lo=1,hi=-1;for(let i=Math.floor(j*n/bins);i<Math.floor((j+1)*n/bins);i++){const x=audio[i];if(!Number.isFinite(x)||Math.abs(x)>1)throw Error('预览含非法样本');lo=Math.min(lo,x);hi=Math.max(hi,x);sq+=x*x;peak=Math.max(peak,Math.abs(x))}waveform.push([lo,hi])}
 const size=1024,windows=Math.min(32,Math.max(1,Math.ceil(n/size))),power=new Float64Array(size/2+1),re=new Float64Array(size),im=new Float64Array(size),hann=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1))),norm=hann.reduce((a,b)=>a+b,0);
 for(let j=0;j<windows;j++){
  const start=windows===1?0:Math.round(j*Math.max(0,n-size)/(windows-1));
  re.fill(0);im.fill(0);
  for(let i=0;i<size;i++)re[i]=(audio[start+i]??0)*hann[i];
  for(let i=1,k=0;i<size;i++){let bit=size>>1;for(;k&bit;bit>>=1)k^=bit;k^=bit;if(i<k){const x=re[i];re[i]=re[k];re[k]=x}}
  for(let len=2;len<=size;len*=2){for(let k=0;k<len/2;k++){const angle=-2*Math.PI*k/len,c=Math.cos(angle),s=Math.sin(angle);for(let i=k;i<size;i+=len){const h=i+len/2,r=re[h]*c-im[h]*s,m=re[h]*s+im[h]*c;re[h]=re[i]-r;im[h]=im[i]-m;re[i]+=r;im[i]+=m}}}
  for(let k=0;k<power.length;k++){const factor=k===0||k===size/2?1:2;power[k]+=(re[k]**2+im[k]**2)*(factor/norm)**2}
 }
 const spectrum=Array.from(power,p=>Math.max(-120,20*Math.log10(Math.max(1e-6,Math.sqrt(p/windows)))));
 return {samples:n,rms:Math.sqrt(sq/n),peak,waveform,spectrum,frequencyStep:SPEECH_RATE/size,windows};
}
// 生成试听用标准 PCM WAV；量化到 int16，不修改源样本。
export function encodeSpeechPreview(audio){
 if(!(audio instanceof Float32Array)||!audio.length||audio.length>SPEECH_RATE*SPEECH_MAX_SECONDS)throw Error('试听样本范围无效');
 const out=new Uint8Array(44+2*audio.length),v=new DataView(out.buffer);
 for(const [p,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<s.length;i++)out[p+i]=s.charCodeAt(i);
 v.setUint32(4,out.length-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,SPEECH_RATE,true);v.setUint32(28,SPEECH_RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,out.length-44,true);
 for(let i=0;i<audio.length;i++){const x=audio[i];if(!Number.isFinite(x)||Math.abs(x)>1)throw Error('试听含非法样本');v.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(x*32768))),true)}
 return out;
}
export function compareSpeechPreview(wav,mode='enhanced'){
 if(mode==='standard'||!SPEECH_PREPROCESS_MODES.includes(mode))throw Error('未知试听增强模式');
 const original=speechFloat32(wav),enhanced=prepareSpeechForAsr(wav,mode);
 return {original:speechPreviewAnalysis(original),enhanced:speechPreviewAnalysis(enhanced.audio),originalSpectrogram:speechSpectrogram(original),enhancedSpectrogram:speechSpectrogram(enhanced.audio),wav:encodeSpeechPreview(enhanced.audio),warnings:enhanced.warnings};
}

// 有界时频图：每个时间桶中心的 512 点 Hann 窗；抽样视图，不是实时全覆盖 STFT。
// 每像素为 -100..0 dBFS 映射到 0..255，频率由低至高、时间由左至右。
export function speechSpectrogram(audio){
 if(!(audio instanceof Float32Array)||!audio.length||audio.length>SPEECH_RATE*SPEECH_MAX_SECONDS)throw Error('声谱图样本范围无效');
 const n=audio.length,size=512,rows=size/2+1,columns=Math.min(192,Math.max(1,Math.ceil(n/256))),pixels=new Uint8Array(columns*rows);
 for(const x of audio)if(!Number.isFinite(x)||Math.abs(x)>1)throw Error('声谱图包含非法样本');
 const re=new Float64Array(size),im=new Float64Array(size),hann=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1))),norm=hann.reduce((a,b)=>a+b,0);
 for(let j=0;j<columns;j++){
  const center=Math.floor((j+.5)*n/columns),start=center-size/2;im.fill(0);
  for(let i=0;i<size;i++)re[i]=(audio[start+i]??0)*hann[i];
  for(let i=1,k=0;i<size;i++){let bit=size>>1;for(;k&bit;bit>>=1)k^=bit;k^=bit;if(i<k){const t=re[i];re[i]=re[k];re[k]=t}}
  for(let len=2;len<=size;len*=2)for(let k=0;k<len/2;k++){
   const a=-2*Math.PI*k/len,c=Math.cos(a),s=Math.sin(a);
   for(let i=k;i<size;i+=len){const h=i+len/2,r=re[h]*c-im[h]*s,m=re[h]*s+im[h]*c;re[h]=re[i]-r;im[h]=im[i]-m;re[i]+=r;im[i]+=m}
  }
  for(let k=0;k<rows;k++){const factor=k===0||k===size/2?1:2,amp=Math.hypot(re[k],im[k])*factor/norm,db=20*Math.log10(Math.max(1e-5,amp));pixels[j*rows+k]=Math.round(Math.max(0,Math.min(1,(db+100)/100))*255)}
 }
 return {samples:n,columns,rows,frequencyStep:SPEECH_RATE/size,pixels};
}
export function validateSpeechSpectrogram(q,n){
 if(!Number.isSafeInteger(n)||n<1||n>SPEECH_RATE*SPEECH_MAX_SECONDS||q?.samples!==n||q.columns!==Math.min(192,Math.max(1,Math.ceil(n/256)))||q.rows!==257||q.frequencyStep!==31.25||!(q.pixels instanceof Uint8Array)||q.pixels.length!==q.columns*q.rows)throw Error('声谱图数据无效');
 return q;
}
