import {GAME_VIDEO_LIMIT,GAME_IMAGE_DATA_LIMIT,gameVideoTimes,gameVideoSignature,gameImageScale} from '../public/gameanything-ai-core.mjs';
function waitMedia(video,event,signal,action){
 signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
  let timer;const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',failed);signal.removeEventListener('abort',aborted)};
  const done=()=>{cleanup();resolve()},failed=()=>{cleanup();reject(Error('浏览器无法解码视频'))},aborted=()=>{cleanup();reject(signal.reason||new DOMException('已取消','AbortError'))};
  video.addEventListener(event,done,{once:true});video.addEventListener('error',failed,{once:true});signal.addEventListener('abort',aborted,{once:true});
  timer=setTimeout(()=>{cleanup();reject(Error('本地视频解码超时'))},15000);
  try{action()}catch(e){cleanup();reject(e)}
 });
}
export async function prepareGameVideo(file,signal){
 signal.throwIfAborted();
 if(!file||!Number.isSafeInteger(file.size)||file.size<12||file.size>GAME_VIDEO_LIMIT||!['video/mp4','video/webm'].includes(file.type))throw Error('请选择20 MiB以内的MP4或WebM视频');
 gameVideoSignature(new Uint8Array(await file.slice(0,12).arrayBuffer()),file.type);signal.throwIfAborted();
 const video=document.createElement('video'),canvas=document.createElement('canvas');
 let url=null;
 try{
  video.preload='metadata';video.muted=true;video.playsInline=true;
  url=URL.createObjectURL(file);
  await waitMedia(video,'loadedmetadata',signal,()=>{video.src=url});
  const times=gameVideoTimes(video.duration),dim=gameImageScale(video.videoWidth,video.videoHeight);
  canvas.width=dim.width;canvas.height=dim.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('无法创建本地画布');
  const frames=[];let total=0;
  for(const time of times){
   signal.throwIfAborted();
   await waitMedia(video,'seeked',signal,()=>{video.currentTime=time});
   if(video.readyState<2)await waitMedia(video,'loadeddata',signal,()=>{});
   signal.throwIfAborted();
   if(!Number.isFinite(video.currentTime)||Math.abs(video.currentTime-time)>0.1)throw Error('采样时间与实际定位不一致');
   if(video.videoWidth<1||video.videoHeight<1)throw Error('视频画面不可用');
   gameImageScale(video.videoWidth,video.videoHeight);
   ctx.fillStyle='#fff';ctx.fillRect(0,0,dim.width,dim.height);ctx.drawImage(video,0,0,dim.width,dim.height);
   const data=canvas.toDataURL('image/jpeg',0.8);
   if(!data.startsWith('data:image/jpeg;base64,'))throw Error('视频帧编码失败');
   total+=data.length;if(total>GAME_IMAGE_DATA_LIMIT)throw Error('视频帧编码后总量超过3 MiB');
   frames.push({time:video.currentTime,url:data});
  }
  return frames;
 }finally{video.pause();video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);canvas.width=canvas.height=0}
}
