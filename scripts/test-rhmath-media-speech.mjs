import assert from 'node:assert/strict';
import {inspectSpeechWav,speechFloat32,prepareSpeechAudio,SPEECH_RATE,SPEECH_MAX_SECONDS} from '../cloudflare-rh/public/toolbox/media-speech-audio.js';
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
