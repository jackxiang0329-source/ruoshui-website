import assert from 'node:assert/strict';
import {inspectSpeechWav,speechFloat32,prepareSpeechAudio,enhanceSpeechAudio,prepareSpeechForAsr,speechPreviewAnalysis,encodeSpeechPreview,compareSpeechPreview,speechSpectrogram,validateSpeechSpectrogram,planSpeechSegments,exportSpeechSegment,SPEECH_BATCH_MAX_SECONDS,SPEECH_RATE,SPEECH_MAX_SECONDS} from '../cloudflare-rh/public/toolbox/media-speech-audio.js';
import {mediaCommand} from '../cloudflare-rh/public/toolbox/media-local-core.js';
function wav(samples=[-32768,0,32767],extra=false){
 const extraBytes=extra?10:0,b=Buffer.alloc(44+extraBytes+samples.length*2);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
 if(extra){b.write('JUNK',36);b.writeUInt32LE(1,40);b[44]=7}
 const p=36+extraBytes;b.write('data',p);b.writeUInt32LE(samples.length*2,p+4);samples.forEach((s,i)=>b.writeInt16LE(s,p+8+i*2));return b;
}
for(const extra of [false,true]){const b=wav(undefined,extra),info=inspectSpeechWav(b);assert.equal(info.samples,3);assert.equal(info.sampleRate,SPEECH_RATE);assert.equal(info.seconds,3/16000);assert.deepEqual([...speechFloat32(b)],[-1,0,32767/32768]);const padded=Buffer.concat([Buffer.from([1]),b,Buffer.from([2])]);assert.deepEqual([...speechFloat32(padded.subarray(1,-1))],[-1,0,32767/32768])}
const valid=wav();for(const [offset,value] of [[4,0],[16,17],[20,3],[22,2],[24,44100],[28,16000],[32,1],[34,8],[40,5],[40,1000]]){const b=Buffer.from(valid);b.writeUInt16LE(value,offset);assert.throws(()=>inspectSpeechWav(b))}
assert.throws(()=>inspectSpeechWav(valid.subarray(0,-1)));assert.throws(()=>inspectSpeechWav(wav([])));assert.throws(()=>inspectSpeechWav(new Uint8Array(SPEECH_RATE*SPEECH_MAX_SECONDS*2+65537)));
const task=mediaCommand({name:'lecture.mp4',size:100,operation:'speech'});assert.equal(task.filename,'rhmath-speech.wav');assert.equal(task.mime,'audio/wav');for(const [k,v] of [['-ar','16000'],['-ac','1'],['-c:a','pcm_s16le'],['-t','120'],['-map','0:a:0']])assert.equal(task.args[task.args.indexOf(k)+1],v);
console.log('转写音频契约：PCM 格式、边界、辅助块、截断、采样归一化及固定指令通过');

const prepare=values=>prepareSpeechAudio(wav(values));
for(const constant of [0,500,-32768,32767])assert.throws(()=>prepare(Array(16000).fill(constant)),/恒定/);
assert.throws(()=>prepare([0,1,0,1]),/恒定/);
const weak=Array.from({length:16000},(_,i)=>i%2?256:-256);
const boosted=prepare(weak);assert.equal(boosted.audio.length,weak.length);assert.equal(boosted.metrics.seconds,1);assert.ok(boosted.metrics.gain>1&&boosted.metrics.gain<=4);assert.ok(boosted.warnings.some(w=>w.includes('受限增益')));
const noisy=prepare([2,-2,3,-3]);assert.equal(noisy.metrics.gain,1);assert.ok(noisy.warnings.some(w=>w.includes('电平很低')));
const biased=prepare([5000,15000,5000,15000]);assert.ok(Math.abs(biased.audio.reduce((a,b)=>a+b,0))<1e-6);assert.ok(biased.warnings.some(w=>w.includes('直流')));
const saturated=prepare([-32768,32767,-32768,32767]);assert.equal(saturated.metrics.clippedFraction,1);assert.equal(saturated.metrics.gain,1);assert.ok(saturated.warnings.some(w=>w.includes('削波')));
const asymmetric=prepare([-32768,32767,32767,32767]);assert.ok(asymmetric.metrics.gain<1);assert.ok(asymmetric.audio.every(x=>Math.abs(x)<=0.980001));
const clean=wav([10000,-10000,10000,-10000]),snapshot=Buffer.from(clean);const unchanged=prepareSpeechAudio(clean);assert.deepEqual(unchanged.audio,speechFloat32(clean));assert.deepEqual(unchanged.warnings,[]);assert.deepEqual(clean,snapshot);
const max=Buffer.alloc(44+16000*120*2);wav([0]).copy(max,0,0,44);max.writeUInt32LE(max.length-8,4);max.writeUInt32LE(max.length-44,40);for(let i=44;i<max.length;i+=2)max.writeInt16LE(i%4===0?10000:-10000,i);assert.equal(prepareSpeechAudio(max).audio.length,16000*120);
console.log('语音预处理：恒定信号、低电平、增益限制、直流、削波、峰值余量、无修改原件及 120 秒边界通过');

function longWav(n,sample){
 const b=Buffer.alloc(44+n*2);wav([0]).copy(b,0,0,44);b.writeUInt32LE(b.length-8,4);b.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)b.writeInt16LE(sample(i),44+2*i);return b;
}
const source=longWav(25*16000+7,i=>i>=8*16000&&i<9*16000?0:i%2?4000:-4000),plan=planSpeechSegments(source,10);
assert.equal(plan.segments[0].reason,'quiet');assert.ok(plan.segments[0].endSample>=8*16000&&plan.segments[0].endSample<=9*16000);
let cursor=0;for(const s of plan.segments){
 assert.equal(s.startSample,cursor);assert.ok(s.endSample>s.startSample&&s.endSample-s.startSample<=160000);
 const result=exportSpeechSegment(source,s);assert.equal(inspectSpeechWav(result).samples,s.endSample-s.startSample);
 assert.deepEqual(Buffer.from(result.subarray(44)),source.subarray(44+2*s.startSample,44+2*s.endSample));cursor=s.endSample;
}
assert.equal(cursor,25*16000+7);
const loud=planSpeechSegments(longWav(21*16000,i=>i%2?5000:-5000),10);assert.equal(loud.segments[0].reason,'limit');assert.equal(loud.segments[0].endSample,160000);
assert.equal(planSpeechSegments(longWav(11*16000,()=>0),10).segments[0].reason,'quiet');
const tiny=wav([1],true);assert.equal(inspectSpeechWav(exportSpeechSegment(tiny,planSpeechSegments(tiny).segments[0])).samples,1);
for(const t of [0,9,121,1.2,NaN,Infinity,'10'])assert.throws(()=>planSpeechSegments(source,t));
for(const s of [{startSample:-1,endSample:10},{startSample:1,endSample:20},{startSample:16,endSample:16},{startSample:0,endSample:999999999}])assert.throws(()=>exportSpeechSegment(source,s));
const long=longWav(SPEECH_BATCH_MAX_SECONDS*16000,i=>i%2?2000:-2000),lp=planSpeechSegments(long);
assert.equal(lp.samples,900*16000);assert.equal(lp.segments.length,8);assert.throws(()=>inspectSpeechWav(long));assert.throws(()=>exportSpeechSegment(long,{startSample:0,endSample:120*16000+1}));
assert.throws(()=>planSpeechSegments(longWav(900*16000+1,()=>0)));
assert.throws(()=>planSpeechSegments(source.subarray(0,-1)));
console.log('长 WAV 自动分段：低能量/硬上限、无缺口/重叠、逐字节一致、非整帧尾部、15 分钟与单段 ASR 边界通过');

const tone=(hz,amp=.2,len=32000)=>Float32Array.from({length:len},(_,i)=>amp*Math.sin(2*Math.PI*hz*i/16000));
const rms=(x,start=16000)=>Math.sqrt(x.subarray(start).reduce((s,v)=>s+v*v,0)/(x.length-start));
const low=tone(20),high=tone(1000),lowEnhanced=enhanceSpeechAudio(low),highEnhanced=enhanceSpeechAudio(high);
assert.ok(rms(lowEnhanced.audio)/rms(low)<.08);assert.ok(rms(highEnhanced.audio)/rms(high)>.98);
assert.equal(lowEnhanced.audio.length,low.length);assert.equal(lowEnhanced.metrics.samples,low.length);assert.equal(highEnhanced.metrics.gateApplied,false);assert.ok(highEnhanced.metrics.afterPeak<=.980001);
const variable=Float32Array.from({length:64000},(_,i)=>(i<32000?.005:.15)*Math.sin(2*Math.PI*440*i/16000)),snapshotFloat=variable.slice(),filtered=enhanceSpeechAudio(variable);
assert.equal(filtered.metrics.gateApplied,true);assert.ok(filtered.metrics.attenuatedFrames>0);assert.ok(rms(filtered.audio.subarray(0,32000))<.5*rms(variable.subarray(0,32000)));assert.ok(rms(filtered.audio,48000)>.95*rms(variable,48000));assert.ok(filtered.audio.every(Number.isFinite));assert.deepEqual(variable,snapshotFloat);
const zero=enhanceSpeechAudio(new Float32Array(3200));assert.ok(zero.audio.every(x=>x===0));assert.equal(zero.metrics.gateApplied,false);
const veryWeak=enhanceSpeechAudio(tone(440,.0003));assert.equal(veryWeak.metrics.gateApplied,false);assert.ok(veryWeak.metrics.afterRms>0);
const impulse=new Float32Array(3200);impulse[100]=1;assert.ok(enhanceSpeechAudio(impulse).metrics.afterPeak<=.980001);
for(const x of [[],new Float32Array(0),Float32Array.of(NaN),Float32Array.of(Infinity),Float32Array.of(1.1),new Float32Array(120*16000+1)])assert.throws(()=>enhanceSpeechAudio(x));
assert.equal(enhanceSpeechAudio(Float32Array.of(.1,.2,.3)).audio.length,3);
const longest=enhanceSpeechAudio(tone(440,.1,120*16000));assert.equal(longest.audio.length,120*16000);assert.ok(longest.metrics.afterPeak<=.980001);
assert.deepEqual(prepareSpeechForAsr(clean,'standard'),prepareSpeechAudio(clean));assert.throws(()=>prepareSpeechForAsr(clean,'unknown'));assert.ok(prepareSpeechForAsr(clean,'enhanced').enhancement);
console.log('传统DSP增强：频率响应、低能量衰减、弱声保护、峰值、非有限样本、时长上限及默认兼容通过');

const previewTone=tone(1000),analysis=speechPreviewAnalysis(previewTone);
assert.equal(analysis.frequencyStep,15.625);assert.equal(analysis.spectrum.length,513);assert.equal(analysis.waveform.length,256);assert.equal(analysis.windows,32);assert.equal(analysis.spectrum.indexOf(Math.max(...analysis.spectrum)),64);assert.ok(Math.abs(analysis.spectrum[64]-20*Math.log10(.2))<.01);assert.ok(Math.abs(analysis.rms-.2/Math.sqrt(2))<1e-7);
const audition=encodeSpeechPreview(previewTone),decoded=speechFloat32(audition);assert.equal(inspectSpeechWav(audition).samples,previewTone.length);assert.ok(decoded.every((x,i)=>Math.abs(x-previewTone[i])<=1/32768));
assert.deepEqual(Array.from(speechFloat32(encodeSpeechPreview(Float32Array.of(-1,1)))),[-1,32767/32768]);
const comparison=compareSpeechPreview(encodeSpeechPreview(tone(20)));assert.ok(comparison.enhanced.rms/comparison.original.rms<.08);assert.equal(comparison.original.samples,comparison.enhanced.samples);assert.equal(inspectSpeechWav(comparison.wav).samples,32000);assert.ok(comparison.warnings.length);
const silentAnalysis=speechPreviewAnalysis(new Float32Array(1024));assert.ok(silentAnalysis.spectrum.every(v=>v===-120));assert.equal(silentAnalysis.rms,0);assert.throws(()=>compareSpeechPreview(encodeSpeechPreview(new Float32Array(1024))),/恒定/);
const shortAnalysis=speechPreviewAnalysis(Float32Array.of(.2,-.1,.3));assert.equal(shortAnalysis.waveform.length,3);assert.equal(shortAnalysis.windows,1);assert.ok(shortAnalysis.spectrum.every(Number.isFinite));
for(const x of [[],new Float32Array(),Float32Array.of(NaN),Float32Array.of(Infinity),Float32Array.of(1.1),new Float32Array(1920001)]){assert.throws(()=>speechPreviewAnalysis(x));assert.throws(()=>encodeSpeechPreview(x))}
const fullAnalysis=speechPreviewAnalysis(tone(440,.1,1920000));assert.equal(fullAnalysis.samples,1920000);assert.equal(fullAnalysis.windows,32);assert.equal(fullAnalysis.waveform.length,256);
console.log('音频试听：FFT频率定位、真实电平、包络、PCM量化、恒定段及资源边界通过');

const steadyRms=x=>Math.sqrt(x.subarray(32000).reduce((s,v)=>s+v*v,0)/(x.length-32000));
for(const hum of [50,60]){
 for(let h=1;h<=4;h++){
  const x=tone(hum*h,.2,64000),base=enhanceSpeechAudio(x),filtered=enhanceSpeechAudio(x,hum);
  assert.ok(steadyRms(filtered.audio)<.02*steadyRms(base.audio));assert.equal(filtered.audio.length,x.length);assert.ok(filtered.audio.every(Number.isFinite));
 }
 const x=tone(1000,.2,64000),base=enhanceSpeechAudio(x),filtered=enhanceSpeechAudio(x,hum);
 assert.ok(steadyRms(filtered.audio)>.99*steadyRms(base.audio));assert.ok(filtered.metrics.afterPeak<=.98);
 assert.ok(compareSpeechPreview(encodeSpeechPreview(x),'enhanced'+hum).warnings.some(w=>w.includes(hum+' Hz')));
}
assert.throws(()=>enhanceSpeechAudio(tone(440),55));assert.throws(()=>compareSpeechPreview(encodeSpeechPreview(tone(440)),'standard'));
console.log('电源嗡声陷波：50/60Hz及前三次谐波、通带、峰值、时间轴和模式校验通过');

const changingTone=Float32Array.from({length:64000},(_,i)=>.2*Math.sin(2*Math.PI*(i<32000?1000:2000)*i/16000)),spectrogram=speechSpectrogram(changingTone);
const columnPeak=(q,j)=>{const v=q.pixels.subarray(j*q.rows,(j+1)*q.rows);return v.indexOf(Math.max(...v))*q.frequencyStep};
assert.equal(spectrogram.columns,192);assert.equal(spectrogram.rows,257);assert.equal(spectrogram.pixels.length,49344);assert.equal(columnPeak(spectrogram,20),1000);assert.equal(columnPeak(spectrogram,170),2000);assert.equal(validateSpeechSpectrogram(spectrogram,64000),spectrogram);
assert.ok(speechSpectrogram(new Float32Array(16000)).pixels.every(v=>v===0));assert.equal(speechSpectrogram(Float32Array.of(.2)).columns,1);assert.equal(speechSpectrogram(tone(440,.2,1920000)).pixels.length,49344);
for(const x of [[],new Float32Array(),Float32Array.of(NaN),Float32Array.of(Infinity),Float32Array.of(1.1),new Float32Array(1920001)])assert.throws(()=>speechSpectrogram(x));
for(const patch of [{rows:258},{columns:193},{samples:1},{frequencyStep:15.625},{pixels:[]},{pixels:new Uint8Array(1)}])assert.throws(()=>validateSpeechSpectrogram({...spectrogram,...patch},64000));
const humSpec=compareSpeechPreview(encodeSpeechPreview(tone(50,.2,64000)),'enhanced50');assert.equal(humSpec.originalSpectrogram.samples,humSpec.enhancedSpectrogram.samples);assert.ok(humSpec.enhancedSpectrogram.pixels[150*257+2]<humSpec.originalSpectrogram.pixels[150*257+2]);
console.log('声谱图：时变频率定位、原始与增强时频对照、静音和容量边界通过');
