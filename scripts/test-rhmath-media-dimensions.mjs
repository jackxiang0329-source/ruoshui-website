import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mediaCommand,mediaExtension} from '../cloudflare-rh/public/toolbox/media-local-core.js';
const root=await mkdtemp(join(tmpdir(),'rhmath-dimensions-'));
const ff=(args)=>execFileSync('ffmpeg',['-v','error','-y',...args],{cwd:root,timeout:30000,stdio:['ignore','pipe','pipe']});
try{
 for(const name of ['mp4',null,undefined,123,'a.m3u8'])assert.equal(mediaExtension(name),null);
 let count=0;
 for(const [w,h] of [[160,120],[64,2048],[2048,64],[101,203]]){
  // 原创纯色视频，RGB/FFV1 保留奇数分辨率；不依赖外部媒体。
  ff(['-f','lavfi','-i',`testsrc=size=${w}x${h}:rate=4:duration=1`,'-c:v','ffv1','-pix_fmt','bgr0','input.mkv']);
  const size=(await stat(join(root,'input.mkv'))).size;
  for(const [operation,quality,cap] of [['mp4','balanced',1280],['webm','balanced',1280],['mute','balanced',1280],['trim','balanced',1280],['compress','balanced',960],['compress','small',640],['frame','balanced',1280]]){
   const task=mediaCommand({name:'input.mkv',size,operation,quality,start:0,duration:.5});
   if(operation==='webm'){
    for(const [flag,value] of [['-c:v','libvpx'],['-threads','1'],['-deadline','good'],['-cpu-used','4'],['-crf','20'],['-b:v','250k'],['-pix_fmt','yuv420p'],['-c:a','libopus']]){
     const index=task.args.indexOf(flag);
     assert.ok(index>task.args.indexOf('-i')+1,flag+' must be an output option');
     assert.equal(task.args[index+1],value,flag);
     assert.equal(task.args.filter(arg=>arg===flag).length,1,flag+' duplicate');
    }
   }
   ff(task.args);
   const data=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,pix_fmt','-of','json',task.output],{cwd:root,timeout:30000,encoding:'utf8'})).streams[0];
   assert.ok(data.width>=1&&data.height>=1&&data.width<=cap&&data.height<=cap,`${operation} ${w}x${h}: ${JSON.stringify(data)}`);
   if(operation!=='frame'){assert.equal(data.width%2,0);assert.equal(data.height%2,0);assert.equal(data.pix_fmt,'yuv420p')}
   const factor=Math.min(1,cap/w,cap/h);assert.ok(Math.abs(data.width-w*factor)<=2);assert.ok(Math.abs(data.height-h*factor)<=2);
   assert.equal(data.codec_name,operation==='frame'?'png':operation==='webm'?'vp8':'h264');count++;
   console.log(`${operation}/${quality} ${w}x${h} -> ${data.width}x${data.height}`);
  }
 }
 assert.equal(count,28);console.log('原生 FFmpeg：28 项横竖屏、极端长宽比及奇数尺寸真实输出通过（非 WASM）');
}finally{await rm(root,{recursive:true,force:true})}
