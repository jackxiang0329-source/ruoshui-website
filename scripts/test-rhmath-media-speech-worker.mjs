import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {inspectSpeechWav,validateSpeechPlan} from '../cloudflare-rh/public/toolbox/media-speech-audio.js';
// Node真实线程适配浏览器Worker消息接口，不替代Chromium验收。
const url=new URL('../cloudflare-rh/public/toolbox/media-speech-worker.js',import.meta.url).href;
const wrapper='import {parentPort} from "node:worker_threads";globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};await import('+JSON.stringify(url)+');parentPort.on("message",data=>self.onmessage({data}));';
const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(wrapper)));
const messages=[];let pending=null,workerError=null;
worker.on('message',data=>{messages.push(data);if(pending&&data.type!=='progress'){const p=pending;pending=null;clearTimeout(p.timer);p.resolve(data)}});
worker.on('error',e=>{workerError=e;if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(e)}});
function request(data){return new Promise((resolve,reject)=>{if(workerError)return reject(workerError);const timer=setTimeout(()=>{pending=null;reject(Error('Worker 测试超时'))},15000);pending={resolve,reject,timer};worker.postMessage(data)})}
function fixture(n){const b=Buffer.alloc(44+2*n);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(i>=128000&&i<144000?0:i%2?4000:-4000,44+i*2);return b}
try{
 const input=fixture(25*16000+7),r=await request({type:'plan',file:new Blob([input]),target:10});assert.equal(r.type,'plan');const plan=validateSpeechPlan(r.plan,10);assert.equal(plan.segments.length,3);
 const progress=messages.filter(m=>m.type==='progress').map(m=>m.percent);assert.equal(progress[0],0);assert.equal(progress.at(-1),100);assert.ok(progress.length<=21);assert.ok(progress.every((v,i)=>!i||v>progress[i-1]));
 let cursor=0;for(const [index,s] of plan.segments.entries()){const out=await request({type:'export',index});assert.equal(out.type,'export');assert.equal(out.index,index);assert.ok(out.wav instanceof ArrayBuffer);const b=Buffer.from(out.wav);assert.equal(inspectSpeechWav(b).samples,s.endSample-cursor);assert.deepEqual(b.subarray(44),input.subarray(44+cursor*2,44+s.endSample*2));cursor=s.endSample}
 assert.equal(cursor,plan.samples);
 const preview=await request({type:'preview',index:0});assert.equal(preview.type,'preview');assert.equal(preview.index,0);assert.equal(preview.original.samples,plan.segments[0].endSample);assert.equal(preview.enhanced.samples,preview.original.samples);assert.equal(preview.original.spectrum.length,513);assert.equal(preview.enhanced.waveform.length,256);assert.equal(inspectSpeechWav(new Uint8Array(preview.wav)).samples,preview.original.samples);assert.ok(preview.warnings.length);assert.ok(preview.originalSpectrogram.pixels instanceof Uint8Array);assert.equal(preview.originalSpectrogram.samples,preview.original.samples);assert.equal(preview.originalSpectrogram.pixels.length,preview.originalSpectrogram.columns*257);assert.equal(preview.enhancedSpectrogram.pixels.length,preview.originalSpectrogram.pixels.length);
 const originalAgain=await request({type:'export',index:0});assert.equal(originalAgain.type,'export');assert.deepEqual(Buffer.from(originalAgain.wav).subarray(44),input.subarray(44,44+2*plan.segments[0].endSample));

 for(const mutate of [p=>p.samples++,p=>p.seconds=0,p=>p.segments[0].startSample=1,p=>p.segments[0].endSample=999999999,p=>p.segments[0].startMs=1,p=>p.segments[0].reason='invalid',p=>p.segments.pop(),p=>p.segments[1].startSample+=16,p=>p.segments.at(-1).reason='limit']){const p=structuredClone(plan);mutate(p);assert.throws(()=>validateSpeechPlan(p,10))}
 assert.equal((await request({type:'export',index:999})).type,'error');assert.equal((await request({type:'export',index:0})).type,'error');assert.equal((await request({type:'plan',file:new Blob([input]),target:10})).type,'error');
 console.log('真实 Node Worker：进度、跨线程 Blob、按需导出、完整样本、非法计划及错误释放通过');
}finally{await worker.terminate()}
