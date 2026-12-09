import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mediaCommand} from '../cloudflare-rh/public/toolbox/media-local-core.js';
import {inspectSpeechWav,inspectLongSpeechWav,planSpeechSegments,speechFloat32} from '../cloudflare-rh/public/toolbox/media-speech-audio.js';
const dir=await mkdtemp(join(tmpdir(),'rhmath-speech-native-'));
const ff=args=>execFileSync('ffmpeg',['-v','error','-y',...args],{cwd:dir,timeout:30000,stdio:['ignore','pipe','pipe']});
try{
 for(const [name,args,expected] of [
  ['input.wav',['-f','lavfi','-i','sine=frequency=440:sample_rate=44100:duration=1','-ac','2','-c:a','pcm_s16le'],1],
  ['input.mkv',['-f','lavfi','-i','testsrc2=size=160x120:rate=10:duration=2','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2','-map','0:v','-map','1:a','-c:v','ffv1','-c:a','pcm_s16le'],2],
  ['input.wav',['-f','lavfi','-i','sine=frequency=440:sample_rate=8000:duration=130','-c:a','pcm_s16le'],120]
 ]){
  ff([...args,name]);const task=mediaCommand({name,size:(await stat(join(dir,name))).size,operation:'speech'});ff(task.args);
  const bytes=await readFile(join(dir,task.output)),info=inspectSpeechWav(bytes),pcm=speechFloat32(bytes);
  assert.equal(info.seconds,expected);assert.equal(pcm.length,expected*16000);assert.ok(pcm.some(x=>Math.abs(x)>0.01));
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',task.output],{cwd:dir,encoding:'utf8',timeout:30000}));assert.equal(probe.streams.length,1);const a=probe.streams[0];assert.equal(a.codec_name,'pcm_s16le');assert.equal(a.sample_rate,'16000');assert.equal(a.channels,1);
  console.log(name+' => '+info.seconds+' 秒 / '+info.samples+' 样本 / '+bytes.length+' 字节');
 }
 ff(['-f','lavfi','-i','sine=frequency=440:sample_rate=16000:duration=4','-af','volume=enable=lt(t\\,2):volume=0','-c:a','pcm_s16le','input.wav']);
 const segment=mediaCommand({name:'input.wav',size:(await stat(join(dir,'input.wav'))).size,operation:'speech',speechStart:2,speechDuration:1});ff(segment.args);
 const segmentData=await readFile(join(dir,segment.output));assert.equal(inspectSpeechWav(segmentData).seconds,1);assert.ok(speechFloat32(segmentData).some(x=>Math.abs(x)>0.01));
 ff(['-f','lavfi','-i','sine=frequency=440:sample_rate=8000:duration=905','-c:a','libmp3lame','-b:a','24k','input.mp3']);
 const full=mediaCommand({name:'input.mp3',size:(await stat(join(dir,'input.mp3'))).size,operation:'speech-long',speechDuration:900});ff(full.args);
 const fullBytes=await readFile(join(dir,full.output));assert.equal(inspectLongSpeechWav(fullBytes).samples,14400000);assert.throws(()=>inspectSpeechWav(fullBytes));assert.equal(planSpeechSegments(fullBytes).samples,14400000);assert.ok(fullBytes.length<32*1024*1024);
 ff(['-f','lavfi','-i','testsrc2=size=160x120:rate=10:duration=1','-c:v','ffv1','input.mkv']);
 const silent=mediaCommand({name:'input.mkv',size:(await stat(join(dir,'input.mkv'))).size,operation:'speech'});assert.throws(()=>ff(silent.args));
 console.log('原生 FFmpeg：立体声、视频音轨、130 秒限长以及无音轨拒绝通过（非 WASM/ASR）');
}finally{await rm(dir,{recursive:true,force:true})}
