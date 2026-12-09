import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {checkpointIdentity,encodeCheckpoint,decodeCheckpoint,CHECKPOINT_MAX_BYTES} from '../cloudflare-rh/public/toolbox/media-asr-checkpoint.js';
import {ASR_PREFIX,ASR_RELEASE,ASR_VERSION,ASR_MODEL,ASR_REVISION,ASR_FILES,validAsrManifest} from '../cloudflare-rh/public/toolbox/media-asr-contract.js';
import {runLocalAsr,runBatchAsr,transcriptSrt,sourceOffsetMs,restoreSourceTimeline} from '../cloudflare-rh/public/toolbox/media-asr-core.js';
import {asrPins,asrObjectKey,asrAssetResponse} from '../cloudflare-rh/src/media-asr-assets.mjs';
import {parseSubtitles} from '../cloudflare-rh/public/toolbox/media-subtitles-core.js';
const waveform=()=>{const b=Buffer.alloc(44+64000);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(64000,40);b.writeInt16LE(-32768,44);return b};
const raw={chunks:[{timestamp:[0,.5],text:' 中文 '},{timestamp:[1,2.02],text:' 识别\n\n正文 '}]};
const normalized=transcriptSrt(raw,32000);assert.deepEqual(parseSubtitles(normalized.srt).cues,[{start:0,end:500,text:'中文'},{start:1000,end:2000,text:'识别\n正文'}]);assert.ok(normalized.warnings.some(w=>w.includes('裁到')));
assert.ok(transcriptSrt({chunks:[{timestamp:[0,null],text:'a'}]},32000).warnings.some(w=>w.includes('估计')));
for(const chunks of [[],[{timestamp:[0,3],text:'a'}],[{timestamp:[0,.5],text:'-->'}],[{timestamp:[0,null],text:'a'},{timestamp:[1,2],text:'b'}],[{timestamp:[1,1.0001],text:'a'}],[{timestamp:[1,2],text:'a'},{timestamp:[0,.5],text:'b'}],[{timestamp:[-1,1],text:'a'}],[{timestamp:[0,1],text:' '}],[{timestamp:[0,1],text:'x'.repeat(1048576)}]])assert.throws(()=>transcriptSrt({chunks},32000));
const wav=waveform(),stages=[],env={version:ASR_VERSION,backends:{onnx:{wasm:{}}}};let calls=0,disposed=0;
const runtime={env,pipeline:async(task,model,options)=>{calls++;assert.equal(task,'automatic-speech-recognition');assert.equal(model,ASR_MODEL);assert.deepEqual(options,{device:'wasm',dtype:'q8',local_files_only:true});assert.equal(env.allowRemoteModels,false);assert.equal(env.allowLocalModels,true);assert.equal(env.localModelPath,ASR_PREFIX+'models/');assert.equal(env.useBrowserCache,false);assert.deepEqual(env.backends.onnx.wasm,{wasmPaths:ASR_PREFIX+'runtime/',numThreads:1,proxy:false});return Object.assign(async(audio,opts)=>{assert.ok(audio instanceof Float32Array);assert.equal(audio.length,32000);assert.equal(audio[0],-1);assert.deepEqual(opts,{task:'transcribe',language:'chinese',return_timestamps:true,chunk_length_s:30,stride_length_s:5});return raw},{dispose:async()=>{disposed++}})}};
assert.deepEqual(await runLocalAsr(runtime,wav,'chinese',s=>stages.push(s)),normalized);assert.deepEqual(stages,['loading','inference']);assert.equal(disposed,1);
await assert.rejects(runLocalAsr(runtime,wav,'unknown'));await assert.rejects(runLocalAsr(runtime,new Uint8Array(44),'chinese'));await assert.rejects(runLocalAsr({...runtime,env:{...env,version:'wrong'}},wav,'chinese'));assert.equal(calls,1);
await assert.rejects(runLocalAsr({...runtime,pipeline:async()=>Object.assign(async()=>{throw Error('inference failed')},{dispose:async()=>{disposed++}})},wav,'auto'),/inference failed/);assert.equal(disposed,2);
const pins={release:ASR_RELEASE,assets:Object.fromEntries(ASR_FILES.map((n,i)=>[n,{bytes:3,sha256:i.toString(16).padStart(64,'0')}]))};const rawPins=JSON.stringify(pins);assert.equal(asrPins(rawPins).bytes,ASR_FILES.length*3);assert.equal(asrPins(JSON.stringify({...pins,release:'wrong'})),null);assert.equal(asrPins(JSON.stringify({...pins,assets:{...pins.assets,'bad':{bytes:1,sha256:'0'.repeat(64)}}})),null);
const items=new Map(ASR_FILES.map(n=>{const p=pins.assets[n];return [asrObjectKey(n,p),{size:3,customMetadata:{release:ASR_RELEASE,sha256:p.sha256}}]}));let heads=0,gets=0;
const bucket={head:async k=>{heads++;return items.get(k)},get:async k=>{gets++;const o=items.get(k);return o?{...o,body:new ReadableStream({start(c){c.enqueue(Uint8Array.of(1,2,3));c.close()}})}:null}};
const config={RHMATH_ASR_ENGINE_ENABLED:'1',RHMATH_ASR_ENGINE_PINS:rawPins,RHMATH_ASR_ENGINE_ASSETS:bucket};const request=(name,method='GET',headers={})=>new Request('https://rhmath.pages.dev'+ASR_PREFIX+name,{method,headers});
assert.equal((await asrAssetResponse(request('manifest.json'),{})).status,503);assert.equal(heads,0);
assert.equal((await asrAssetResponse(request('bad.js'),config)).status,404);assert.equal((await asrAssetResponse(request('manifest.json?x=1'),config)).status,404);assert.equal((await asrAssetResponse(request('manifest.json','POST'),config)).status,405);
const m=await (await asrAssetResponse(request('manifest.json'),config)).json();assert.ok(validAsrManifest(m));assert.equal(m.model,ASR_MODEL);assert.equal(m.revision,ASR_REVISION);assert.equal(heads,ASR_FILES.length);
for(const n of ASR_FILES){const res=await asrAssetResponse(request(n,'GET',{Range:'bytes=0-1'}),config);assert.equal(res.status,200);assert.equal(res.headers.get('Content-Length'),'3');assert.equal(res.headers.get('Cross-Origin-Resource-Policy'),'same-origin');assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[1,2,3]);assert.equal((await asrAssetResponse(request(n,'HEAD'),config)).body,null)}
const key=asrObjectKey(ASR_FILES[0],pins.assets[ASR_FILES[0]]);items.delete(key);assert.equal((await asrAssetResponse(request('manifest.json'),config)).status,503);assert.equal((await asrAssetResponse(request(ASR_FILES[0]),config)).status,503);
console.log('ASR 契约：字幕边界、WAV/采样、模拟真实库接口配置与释放、16 项同源资源及失败关闭通过（未运行真实模型）');

const silent=waveform();silent.fill(0,44);const before=calls;
await assert.rejects(runLocalAsr(runtime,silent,'chinese'),/恒定/);assert.equal(calls,before);
const weak=waveform();for(let p=44;p<weak.length;p+=2)weak.writeInt16LE(p%4===0?256:-256,p);
const enhancedRuntime={env,pipeline:async()=>async audio=>{assert.ok(Math.abs(audio[0])>256/32768);assert.equal(audio.length,32000);return raw}};
const enhanced=await runLocalAsr(enhancedRuntime,weak,'auto');assert.equal(enhanced.srt,normalized.srt);assert.ok(enhanced.warnings.some(w=>w.includes('受限增益')));assert.ok(enhanced.warnings.some(w=>w.includes('裁到')));
console.log('ASR 信号调理：静音不加载模型、弱信号增益、时间轴不变和提示透传通过');

assert.equal(sourceOffsetMs('120.125'),120125);assert.equal(sourceOffsetMs('86400'),86400000);
for(const v of ['', '-1','86400.001','1e3','1.0001','Infinity',' 1',1])assert.throws(()=>sourceOffsetMs(v));
assert.equal(restoreSourceTimeline(normalized.srt,0),normalized.srt);
assert.deepEqual(parseSubtitles(restoreSourceTimeline(normalized.srt,120125)).cues,[{start:120125,end:120625,text:'中文'},{start:121125,end:122125,text:'识别\n正文'}]);
assert.equal(parseSubtitles(restoreSourceTimeline(normalized.srt,86400000)).cues[0].start,86400000);
for(const v of [-1,86400001,1.5,NaN])assert.throws(()=>restoreSourceTimeline(normalized.srt,v));
assert.throws(()=>restoreSourceTimeline('invalid',1000));
console.log('分段字幕原媒体时间轴恢复、毫秒精度及非法偏移拒绝通过');

function batchWav(n,fn){const b=Buffer.alloc(44+n*2);waveform().copy(b,0,0,44);b.writeUInt32LE(b.length-8,4);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(fn(i),44+2*i);return b}
function batchRuntime(fail=0){let loads=0,invocations=0,releases=0;const opts=[];return {runtime:{env:{version:ASR_VERSION,backends:{onnx:{wasm:{}}}},pipeline:async()=>{loads++;return Object.assign(async(audio,o)=>{invocations++;opts.push(o);assert.ok(audio.length<=120*16000);if(invocations===fail)throw Error('batch inference failed');return {chunks:[{timestamp:[0,.5],text:'第'+invocations+'段'}]}},{dispose:async()=>{releases++}})}},stats:()=>({loads,invocations,releases,opts})}}
const long=batchWav(25*16000,i=>i%2?4000:-4000),bm=batchRuntime(),events=[];
const merged=await runBatchAsr(bm.runtime,long,'chinese',10,(s,d)=>events.push({s,...d}));
assert.equal(merged.samples,400000);assert.equal(merged.segments,3);assert.equal(merged.skipped,0);assert.equal(merged.count,3);
assert.deepEqual(parseSubtitles(merged.srt).cues,[{start:0,end:500,text:'第1段'},{start:10000,end:10500,text:'第2段'},{start:20000,end:20500,text:'第3段'}]);
assert.equal(bm.stats().loads,1);assert.equal(bm.stats().invocations,3);assert.equal(bm.stats().releases,1);assert.ok(bm.stats().opts.every(o=>o.language==='chinese'&&o.return_timestamps));
assert.equal(events[0].s,'planning');assert.equal(events.filter(e=>e.s==='loading').length,1);assert.deepEqual(events.filter(e=>e.s==='inference').map(e=>[e.index,e.total]),[[1,3],[2,3],[3,3]]);
const mixed=batchRuntime(),mixedResult=await runBatchAsr(mixed.runtime,batchWav(22*16000,i=>i<11*16000?0:i%2?4000:-4000),'auto',10);
assert.equal(mixedResult.skipped,1);assert.ok(mixedResult.warnings.some(w=>w.includes('恒定')));assert.equal(mixed.stats().invocations,mixedResult.segments-1);assert.ok(parseSubtitles(mixedResult.srt).cues[0].start>=7000);assert.ok(!('language' in mixed.stats().opts[0]));assert.equal(mixed.stats().releases,1);
const allSilent=batchRuntime();await assert.rejects(runBatchAsr(allSilent.runtime,batchWav(11*16000,()=>0),'auto',10),/未获得/);assert.equal(allSilent.stats().loads,0);
const failing=batchRuntime(2);await assert.rejects(runBatchAsr(failing.runtime,long,'chinese',10),/batch inference failed/);assert.equal(failing.stats().invocations,2);assert.equal(failing.stats().releases,1);
await assert.rejects(runBatchAsr(batchRuntime().runtime,long,'unknown',10));await assert.rejects(runBatchAsr(batchRuntime().runtime,long,'auto',9));await assert.rejects(runBatchAsr(batchRuntime().runtime,long.subarray(0,-1),'auto',10));
console.log('长音频连续ASR：模型单次加载、串行推理、全局字幕时间轴、恒定段跳过、异常失败关闭及释放通过（模拟模型）');

const enhancedShort=batchRuntime(),enhancedShortResult=await runLocalAsr(enhancedShort.runtime,batchWav(32000,i=>Math.round(6000*Math.sin(2*Math.PI*20*i/16000))),'auto',()=>{},'enhanced');
assert.equal(enhancedShortResult.enhancement.samples,32000);assert.ok(enhancedShortResult.enhancement.afterRms<enhancedShortResult.enhancement.beforeRms*.15);assert.equal(enhancedShort.stats().loads,1);
const enhancedBatch=batchRuntime(),enhancedBatchResult=await runBatchAsr(enhancedBatch.runtime,batchWav(25*16000,i=>Math.round(6000*Math.sin(2*Math.PI*20*i/16000))),'auto',10,()=>{},'enhanced');
assert.equal(enhancedBatchResult.enhancement.samples,400000);assert.ok(enhancedBatchResult.enhancement.afterRms<enhancedBatchResult.enhancement.beforeRms*.15);assert.equal(enhancedBatch.stats().loads,1);assert.equal(enhancedBatch.stats().releases,1);
assert.equal(merged.enhancement,undefined);await assert.rejects(runLocalAsr(batchRuntime().runtime,long.subarray(0,44),'auto',()=>{},'unknown'),/未知/);await assert.rejects(runBatchAsr(batchRuntime().runtime,long,'auto',10,()=>{},'unknown'),/未知/);
console.log('可选增强模式：短音频、连续ASR电平汇总、模型复用与无效模式校验通过（模拟模型）');

function retryRuntime(failures=[],invalid=false){let calls=0,loads=0,disposed=0;return {runtime:{env:{version:ASR_VERSION,backends:{onnx:{wasm:{}}}},pipeline:async()=>{loads++;return Object.assign(async()=>{calls++;if(failures.includes(calls))throw Error('模拟失败');return {chunks:[{timestamp:invalid?[0,999]:[0,.5],text:'测试'}]}},{dispose:async()=>{disposed++}})}},stats:()=>({calls,loads,disposed})}}
const recovering=retryRuntime([2]),retryStages=[],recovered=await runBatchAsr(recovering.runtime,long,'auto',10,(s,d)=>retryStages.push({s,...d}),'enhanced50',true);
assert.equal(recovered.retries,1);assert.equal(recovered.count,3);assert.deepEqual(recovering.stats(),{calls:4,loads:2,disposed:2});assert.ok(retryStages.some(s=>s.s==='retry'&&s.index===2));assert.deepEqual(parseSubtitles(recovered.srt).cues.map(c=>c.start),[0,10000,20000]);assert.ok(recovered.warnings.some(w=>w.includes('重试成功')));
const retryFailure=retryRuntime([2,3]);await assert.rejects(runBatchAsr(retryFailure.runtime,long,'auto',10,()=>{},'standard',true));assert.deepEqual(retryFailure.stats(),{calls:3,loads:2,disposed:2});
const invalidRetry=retryRuntime([],true);await assert.rejects(runBatchAsr(invalidRetry.runtime,long,'auto',10,()=>{},'standard',true));assert.deepEqual(invalidRetry.stats(),{calls:1,loads:1,disposed:1});
const cappedRetry=retryRuntime([1,3,5,7]);await assert.rejects(runBatchAsr(cappedRetry.runtime,batchWav(45*16000,i=>i%2?4000:-4000),'auto',10,()=>{},'standard',true));assert.deepEqual(cappedRetry.stats(),{calls:7,loads:4,disposed:4});
console.log('连续ASR有界重试：失败段重建、全局时间轴、再次失败关闭、非法结果不重试及全局上限通过');

const snapshots=[],interrupted=retryRuntime([2]);
await assert.rejects(runBatchAsr(interrupted.runtime,long,'auto',10,()=>{},'enhanced50',false,[],r=>snapshots.push(structuredClone(r))));
assert.equal(snapshots.length,1);assert.equal(snapshots[0].length,1);assert.equal(interrupted.stats().disposed,1);
const identity=await checkpointIdentity(long,'auto',10,'enhanced50',webcrypto);
assert.equal(identity.sha256,createHash('sha256').update(long).digest('hex'));
const changed=Buffer.from(long);changed[44]^=1;const changedIdentity=await checkpointIdentity(changed,'auto',10,'enhanced50',webcrypto);assert.notEqual(changedIdentity.sha256,identity.sha256);
const savedText=encodeCheckpoint(identity,snapshots[0]),savedRecords=decodeCheckpoint(savedText,identity);
assert.deepEqual(savedRecords,snapshots[0]);assert.throws(()=>decodeCheckpoint(savedText,changedIdentity));
for(const k of ['version','release','sha256','bytes','language','target','mode'])assert.throws(()=>decodeCheckpoint(savedText,{...identity,[k]:'mismatch'}));
assert.throws(()=>decodeCheckpoint('{',identity));assert.throws(()=>decodeCheckpoint('x'.repeat(CHECKPOINT_MAX_BYTES+1),identity));
const restoredModel=retryRuntime(),restoredEvents=[],restored=await runBatchAsr(restoredModel.runtime,long,'auto',10,(s,d)=>restoredEvents.push({s,...d}),'enhanced50',false,savedRecords,r=>snapshots.push(structuredClone(r)));
assert.deepEqual(restoredModel.stats(),{calls:2,loads:1,disposed:1});assert.equal(restored.resumed,1);assert.equal(restored.count,3);assert.equal(restored.enhancement.samples,400000);
assert.deepEqual(parseSubtitles(restored.srt).cues.map(c=>c.start),[0,10000,20000]);assert.ok(restoredEvents.some(e=>e.s==='resumed'&&e.index===1));
const completedModel=retryRuntime(),completed=await runBatchAsr(completedModel.runtime,long,'auto',10,()=>{},'enhanced50',false,snapshots.at(-1));assert.equal(completed.srt,restored.srt);assert.deepEqual(completedModel.stats(),{calls:0,loads:0,disposed:0});assert.equal(completed.enhancement.samples,restored.enhancement.samples);
for(const mutate of [r=>r[0].index=1,r=>r[0].startSample=1,r=>r[0].endSample=1,r=>r[0].skipped=true,r=>r[0].srt='bad',r=>r[0].srt='1\n00:00:00,000 --> 00:00:59,000\n测试\n',r=>r[0].warnings=[1],r=>r[0].warnings=Array(33).fill('a'),r=>r[0]=null]){
 const bad=structuredClone(savedRecords);mutate(bad);const m=retryRuntime();await assert.rejects(runBatchAsr(m.runtime,long,'auto',10,()=>{},'enhanced50',false,bad));assert.equal(m.stats().loads,0);
}
const silentPrefix=batchWav(25*16000,i=>i<176000?0:i%2?4000:-4000),silentSnaps=[];
await runBatchAsr(retryRuntime().runtime,silentPrefix,'auto',10,()=>{},'standard',false,[],r=>silentSnaps.push(structuredClone(r)));
assert.equal(silentSnaps[0][0].skipped,true);
const silentRestored=await runBatchAsr(retryRuntime().runtime,silentPrefix,'auto',10,()=>{},'standard',false,silentSnaps[0]);assert.equal(silentRestored.resumed,1);assert.ok(silentRestored.skipped>=1);
console.log('断点恢复：真实SHA-256交叉验证、内容变更拒绝、成功段复用、完整恢复无推理、分段和字幕校验通过');

const repeatedFailure=retryRuntime([1]),republished=[];
await assert.rejects(runBatchAsr(repeatedFailure.runtime,long,'auto',10,()=>{},'enhanced50',false,savedRecords,r=>republished.push(structuredClone(r))));
assert.deepEqual(republished,[savedRecords]);
const completedAgain=retryRuntime(),completeRepublished=[];await runBatchAsr(completedAgain.runtime,long,'auto',10,()=>{},'enhanced50',false,snapshots.at(-1),r=>completeRepublished.push(structuredClone(r)));
assert.equal(completeRepublished.length,1);assert.deepEqual(completeRepublished[0],snapshots.at(-1));assert.equal(completedAgain.stats().calls,0);
console.log('断点回归：导入前缀校验后重新发布，恢复再次失败仍可保存，完整断点无需推理');
