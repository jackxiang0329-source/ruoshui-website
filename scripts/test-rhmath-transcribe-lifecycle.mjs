import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {runTool,transcribe} from './rhmath-transcribe.mjs';
const root=await mkdtemp(join(tmpdir(),'rhmath-transcribe-life-'));
const childCode="process.on('SIGTERM',()=>setTimeout(()=>process.exit(0),1000));require('fs').writeFileSync(process.argv[1],String(process.pid));setInterval(()=>{},1000)";
async function ready(path){for(let i=0;i<200;i++){try{return Number(await readFile(path,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;await sleep(10)}}throw Error('测试子进程未就绪')}
function exited(pid){assert.throws(()=>process.kill(pid,0),{code:'ESRCH'})}
try{
 const marker=join(root,'abort.pid'),ctl=new AbortController();
 const aborted=runTool(process.execPath,['-e',childCode,marker],10000,ctl.signal).then(()=>null,e=>e);
 const pid=await ready(marker);ctl.abort();assert.match((await aborted).message,/已取消/);exited(pid);
 const timeoutMarker=join(root,'timeout.pid');
 const timeout=runTool(process.execPath,['-e',childCode,timeoutMarker],1500).then(()=>null,e=>e);
 const timeoutPid=await ready(timeoutMarker);assert.match((await timeout).message,/处理超时/);exited(timeoutPid);
 await assert.rejects(runTool(join(root,'missing-executable'),[],1000));
 await runTool(process.execPath,['-e','process.exit(0)'],1000);
 await assert.rejects(runTool(process.execPath,['-e','process.exit(7)'],1000),/退出码 7/);
 await assert.rejects(runTool(process.execPath,[],1000,AbortSignal.abort()),/已取消/);
 for(const name of ['in.mp4','model.bin','whisper','ffmpeg'])await writeFile(join(root,name),'fixture');
 const options={input:join(root,'in.mp4'),model:join(root,'model.bin'),whisper:join(root,'whisper'),ffmpeg:join(root,'ffmpeg'),output:join(root,'output'),seconds:5,threads:1,language:'zh'};
 await mkdir(options.output);await writeFile(join(options.output,'keep.txt'),'keep');
 let calls=0;await assert.rejects(transcribe(options,{runner:async()=>{calls++}}),/拒绝覆盖/);assert.equal(calls,0);assert.equal(await readFile(join(options.output,'keep.txt'),'utf8'),'keep');
 const cancel=new AbortController();let scratch;
 await assert.rejects(transcribe({...options,output:join(root,'cancelled')},{signal:cancel.signal,runner:async(exe,args)=>{calls++;assert.equal(exe,options.ffmpeg);scratch=args.at(-1);await writeFile(scratch,'audio');cancel.abort()}}),/已取消/);
 assert.equal(calls,1);await assert.rejects(lstat(scratch),{code:'ENOENT'});await assert.rejects(lstat(join(root,'cancelled')),{code:'ENOENT'});
 console.log('真实 Node 子进程：取消/超时后已退出、启动失败与退出码；模拟转写：拒绝覆盖、阶段取消和临时文件清理通过');
}finally{await rm(root,{recursive:true,force:true})}
