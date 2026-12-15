import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseArgs,commands,transcribe} from './rhmath-transcribe.mjs';
const root=await mkdtemp(join(tmpdir(),'rhmath-transcribe-test-'));
try{
 for(const name of ['in.mp4','model.bin','whisper','ffmpeg'])await writeFile(join(root,name),'test');
 const args=['--input',join(root,'in.mp4'),'--output',join(root,'output'),'--model',join(root,'model.bin'),'--whisper',join(root,'whisper'),'--ffmpeg',join(root,'ffmpeg'),'--language','zh'];
 const opts=parseArgs(args);assert.equal(opts.threads,4);assert.equal(opts.seconds,600);
 for(const bad of [['--language','x'],['--threads','9'],['--seconds','601'],['--unknown','x'],['--threads','1','--threads','2']])assert.throws(()=>parseArgs([...args,...bad]));
 const c=commands(opts,opts.input,'/tmp/test.wav','/tmp/subtitle');assert.ok(c.ffmpeg.includes('file,pipe'));assert.ok(c.ffmpeg.includes('16000'));assert.ok(c.whisper.includes('-ng'));assert.ok(c.whisper.includes('-osrt'));
 const calls=[];let scratch;
 const runner=async(exe,a)=>{calls.push(a);if(exe===opts.ffmpeg){scratch=a.at(-1);await writeFile(scratch,'audio')}else{await writeFile(a[a.indexOf('-of')+1]+'.srt','1\n00:00:00,100 --> 00:00:01,200\n你好 RHMath\n')}};
 const result=await transcribe(opts,{runner});assert.deepEqual(result.formats,['srt','vtt','txt']);assert.equal(calls.length,2);
 assert.equal(await readFile(join(opts.output,'transcript.txt'),'utf8'),'你好 RHMath\n');assert.match(await readFile(join(opts.output,'transcript.vtt'),'utf8'),/^WEBVTT/);await assert.rejects(stat(scratch));
 await assert.rejects(transcribe(opts,{runner}));assert.match(await readFile(join(opts.output,'transcript.srt'),'utf8'),/你好/);
 const failed={...opts,output:join(root,'failed')};await assert.rejects(transcribe(failed,{runner:async()=>{throw Error('failed')}}));await assert.rejects(stat(failed.output));
 console.log('离线转写编排：参数、固定命令、三格式输出、拒绝覆盖和失败清理通过（模拟引擎）');
}finally{await rm(root,{recursive:true,force:true})}
