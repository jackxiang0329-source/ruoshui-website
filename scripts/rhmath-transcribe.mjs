// RHMath 本机离线转写候选工具：仅处理本地文件，显式指定已审核引擎与模型。
import {spawn} from 'node:child_process';
import {stat,mkdtemp,readFile,writeFile,rm,mkdir,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {convertSubtitles} from '../cloudflare-rh/public/toolbox/media-subtitles-core.js';
const MAX_INPUT=256*1024*1024,MAX_SECONDS=600;
const LANGUAGES=new Set(['auto','zh','en','ja','ko','fr','de','es','ru']);
const EXTENSIONS=new Set(['.wav','.mp3','.m4a','.aac','.flac','.ogg','.opus','.mp4','.mkv','.webm','.mov','.avi']);
export function parseArgs(argv){
 const opts={language:'auto',threads:4,seconds:MAX_SECONDS};
 const fields=new Set(['input','output','model','whisper','ffmpeg','language','threads','seconds']);
 const seen=new Set();
 for(let i=0;i<argv.length;i+=2){const key=argv[i]?.slice(2),value=argv[i+1];if(!argv[i]?.startsWith('--')||!fields.has(key)||seen.has(key)||!value||value.startsWith('--'))throw Error('参数无效');seen.add(key);opts[key]=value}
 for(const key of ['input','output','model','whisper','ffmpeg'])if(!opts[key])throw Error('缺少 --'+key);
 for(const key of ['threads','seconds'])opts[key]=Number(opts[key]);
 if(!LANGUAGES.has(opts.language)||!Number.isInteger(opts.threads)||opts.threads<1||opts.threads>8||!Number.isInteger(opts.seconds)||opts.seconds<1||opts.seconds>MAX_SECONDS)throw Error('语言、线程或处理时长无效');
 if(!EXTENSIONS.has(extname(opts.input).toLowerCase()))throw Error('不支持的输入媒体类型');
 return opts;
}
export function commands(opts,input,wav,prefix){
 return {
  ffmpeg:['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',input,'-map','0:a:0','-vn','-t',String(opts.seconds),'-ac','1','-ar','16000','-c:a','pcm_s16le',wav],
  whisper:['-m',resolve(opts.model),'-f',wav,'-l',opts.language,'-t',String(opts.threads),'-osrt','-of',prefix,'-ng']
 };
}
export async function runTool(executable,args,timeout,signal){
 return new Promise((ok,fail)=>{
  if(signal?.aborted){fail(Error('已取消'));return}
  const child=spawn(executable,args,{shell:false,stdio:'ignore',windowsHide:true,signal});let expired=false;
  const timer=setTimeout(()=>{expired=true;child.kill('SIGKILL')},timeout);
  child.once('error',e=>{clearTimeout(timer);fail(e)});
  child.once('close',code=>{clearTimeout(timer);if(expired)fail(Error('处理超时'));else if(code!==0)fail(Error(signal?.aborted?'已取消':'引擎执行失败，退出码 '+code));else ok()});
 });
}
async function localFile(path,max=Infinity){const actual=await realpath(resolve(path)),s=await stat(actual);if(!s.isFile()||s.size<=0||s.size>max)throw Error('本地文件无效或过大');return actual}
export async function transcribe(opts,{runner=runTool,signal}={}){
 const input=await localFile(opts.input,MAX_INPUT),model=await localFile(opts.model),whisper=await localFile(opts.whisper),ffmpeg=await localFile(opts.ffmpeg);
 const output=resolve(opts.output);let created=false;const temp=await mkdtemp(join(tmpdir(),'rhmath-transcript-'));
 try{
  const wav=join(temp,'audio.wav'),prefix=join(temp,'speech');
  const args=commands({...opts,model},input,wav,prefix);
  await runner(ffmpeg,args.ffmpeg,120000,signal);
  await localFile(wav,MAX_SECONDS*32000+1024*1024);
  await runner(whisper,args.whisper,900000,signal);
  if(signal?.aborted)throw Error('已取消');
  const sourcePath=await localFile(prefix+'.srt',1024*1024),source=new TextDecoder('utf-8',{fatal:true}).decode(await readFile(sourcePath));
  const files={};for(const fmt of ['srt','vtt','txt'])files[fmt]=convertSubtitles(source,fmt).text;
  // 仅新建输出目录，拒绝覆盖现有成果；失败时清理本次生成的目录。
  await mkdir(output,{mode:0o700});created=true;
  for(const [fmt,text] of Object.entries(files))await writeFile(join(output,'transcript.'+fmt),text,{flag:'wx',mode:0o600});
  return {output,seconds:opts.seconds,formats:Object.keys(files)};
 }catch(e){if(created)await rm(output,{recursive:true,force:true});throw e}
 finally{await rm(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const controller=new AbortController();process.once('SIGINT',()=>controller.abort());process.once('SIGTERM',()=>controller.abort());
 try{const r=await transcribe(parseArgs(process.argv.slice(2)),{signal:controller.signal});console.log('本地字幕生成成功；输出 SRT、VTT、TXT。处理时长上限 '+r.seconds+' 秒。请人工复核转写。')}
 catch(e){console.error('转写失败：'+e.message);process.exitCode=1}
}
