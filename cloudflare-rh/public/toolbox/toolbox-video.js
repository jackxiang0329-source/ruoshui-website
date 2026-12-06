// Local screen recording and bounded video frame sampling. No upload.
import {gifBytes} from './toolbox-media.js';
const fail=m=>{throw Error(m)};
const integer=(v,min,max)=>{if(!String(v??'').trim()||!Number.isInteger(Number(v))||Number(v)<min||Number(v)>max)fail('整数范围 '+min+' 至 '+max);return Number(v)};
const number=(v,min,max)=>{if(!String(v??'').trim()||!Number.isFinite(Number(v))||Number(v)<min||Number(v)>max)fail('数值范围 '+min+' 至 '+max);return Number(v)};
const tracksStop=s=>{for(const track of s?.getTracks()||[])track.stop()};
export async function captureScreen(values,{signal,stopSignal,progress=()=>{},capture=opts=>navigator.mediaDevices.getDisplayMedia(opts)}={}){
 const maxSeconds=integer(values[0],1,120),fps=integer(values[1],5,30);
 if(!navigator.mediaDevices?.getDisplayMedia||typeof MediaRecorder==='undefined')fail('需要支持录屏的安全上下文桌面浏览器');
 signal?.throwIfAborted();stopSignal?.throwIfAborted();
 let stream;
 try{
  // Must run synchronously within the user click, before any awaited import in the UI.
  stream=await capture({video:{frameRate:{ideal:fps,max:fps},width:{ideal:1280,max:1920},height:{ideal:720,max:1080}},audio:false});
  signal?.throwIfAborted();stopSignal?.throwIfAborted();
  const track=stream.getVideoTracks()[0];if(!track||track.readyState!=='live')fail('未选择可录制的画面');
  for(const audio of stream.getAudioTracks()){audio.stop();stream.removeTrack(audio)}
  const settings=track.getSettings();if((settings.width||0)*(settings.height||0)>1920*1080)fail('录屏分辨率超限');
  const mime=['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mime)fail('浏览器不支持录屏编码');
  return await new Promise((resolve,reject)=>{
   const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1500000}),chunks=[];
   let bytes=0,reason=null,finished=false,timer,watchdog;
   const cleanup=()=>{clearTimeout(timer);clearTimeout(watchdog);signal?.removeEventListener('abort',abort);stopSignal?.removeEventListener('abort',stop);track.removeEventListener('ended',stop);tracksStop(stream)};
   const done=(err,result)=>{if(finished)return;finished=true;cleanup();err?reject(Error(err)):resolve(result)};
   const stop=()=>{if(finished)return;if(recorder.state!=='inactive'){try{recorder.stop()}catch{done('录屏停止失败');return}watchdog=setTimeout(()=>done('录屏停止超时'),5000)}};
   const abort=()=>{reason='录屏已取消';stop();if(recorder.state==='inactive'&&!watchdog)done(reason)};
   signal?.addEventListener('abort',abort,{once:true});stopSignal?.addEventListener('abort',stop,{once:true});track.addEventListener('ended',stop,{once:true});
   recorder.ondataavailable=e=>{if(e.data?.size){bytes+=e.data.size;if(bytes>32*1024*1024){reason='录屏超过32 MiB，已取消';stop();return}chunks.push(e.data)}};
   recorder.onerror=()=>{reason='录屏编码失败';stop();done(reason)};
   recorder.onstop=()=>{if(reason)return done(reason);const type=recorder.mimeType||mime,blob=new Blob(chunks,{type});if(!blob.size||blob.size>32*1024*1024)return done('没有有效录屏');done(null,{blob,name:'rhmath-screen.'+(type.includes('mp4')?'mp4':'webm')})};
   try{recorder.start(250);timer=setTimeout(stop,maxSeconds*1000);progress('录屏中（无音频）；点击停止保存，最长 '+maxSeconds+' 秒')}catch(e){done(String(e.message||e))}
  });
 }finally{tracksStop(stream)}
}
function event(video,name,action,signal){
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);video.removeEventListener(name,ok);video.removeEventListener('error',error);signal?.removeEventListener('abort',abort)};
  const ok=()=>{cleanup();resolve()},error=()=>{cleanup();reject(Error('视频解码失败或不受支持'))},abort=()=>{cleanup();reject(Error('视频转换已取消'))};
  if(signal?.aborted)return abort();
  video.addEventListener(name,ok,{once:true});video.addEventListener('error',error,{once:true});signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(error,15000);
  try{action()}catch(e){cleanup();reject(e)}
 });
}
export async function videoGif(values,{signal,progress=()=>{}}={}){
 const [file,a,b,fpsValue,widthValue]=values;
 if(!(file instanceof File)||!['video/mp4','video/webm','video/quicktime'].includes(file.type)||file.size<1||file.size>40*1024*1024)fail('请选择40 MiB以内的MP4/WebM/MOV视频');
 const start=number(a,0,3600),end=number(b,.1,3600),fps=integer(fpsValue,1,10),w=integer(widthValue,32,640);
 if(end<=start||end-start>10)fail('片段须为0至10秒，结束时间大于开始时间');
 const count=Math.ceil((end-start)*fps);if(count<2||count>40)fail('采样帧数须为2至40');
 const url=URL.createObjectURL(file),v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;
 const c=document.createElement('canvas');
 try{
  await event(v,'loadeddata',()=>{v.src=url},signal);
  if(!Number.isFinite(v.duration)||v.duration<=0||end>v.duration+.005||!v.videoWidth||!v.videoHeight||v.videoWidth*v.videoHeight>3840*2160)fail('视频时长、片段或源分辨率无效');
  const h=Math.max(1,Math.round(v.videoHeight*w/v.videoWidth));if(h>1024||w*h*count>8000000)fail('输出总像素超限');
  c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true}),frames=[];
  for(let i=0;i<count;i++){
   signal?.throwIfAborted();const t=Math.min(v.duration-.001,start+i/fps);
   if(Math.abs(v.currentTime-t)>.0005||v.readyState<2)await event(v,'seeked',()=>{v.currentTime=t},signal);
   if(v.readyState<2)fail('无法读取指定视频帧');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(v,0,0,w,h);frames.push(ctx.getImageData(0,0,w,h).data);progress('视频采样 '+(i+1)+' / '+count);
  }
  return {blob:new Blob([gifBytes(w,h,frames,Math.round(100/fps),0)],{type:'image/gif'}),name:'rhmath-video.gif'};
 }finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url);c.width=c.height=1}
}
