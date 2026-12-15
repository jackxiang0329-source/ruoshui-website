// 固定操作映射，不接受任意 FFmpeg 参数、路径或网络协议。
export const MAX_LOCAL_MEDIA_BYTES=32*1024*1024;
export const MEDIA_RUNTIME='/static/media-engine/';
const inputTypes=['mp4','m4v','mov','webm','mkv','avi','mp3','wav','ogg','opus','m4a','aac','flac','mpeg','mpg'];
export function mediaExtension(name){if(typeof name!=='string'||!name.includes('.'))return null;const ext=name.split('.').pop().toLowerCase();return inputTypes.includes(ext)?ext:null}
// 同时限制宽高；按同一比例缩小，视频取偶数以适配 YUV420P。
function boundedScale(cap,even=true){
 const factor=`min(1,min(${cap}/iw,${cap}/ih))`,unit=even?2:1;
 const dimension=axis=>`max(${unit},trunc(${axis}*${factor}/${unit})*${unit})`;
 return `scale=w='${dimension('iw')}':h='${dimension('ih')}'`;
}
export function mediaCommand({name,size,operation,start=0,duration=10,quality='balanced',speechStart=0,speechDuration=120}){
 const ext=mediaExtension(name);if(!ext||!Number.isSafeInteger(size)||size<=0||size>MAX_LOCAL_MEDIA_BYTES)throw Error('请选择受支持且不超过 32 MiB 的媒体文件');
 const input='input.'+ext,common=['-nostdin','-hide_banner','-protocol_whitelist','file,pipe','-i',input],video=['-map','0:v:0','-map','0:a:0?','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart'];
 const choices={
  mp4:{args:[...video,'-crf','23','-vf',boundedScale(1280)],ext:'mp4',mime:'video/mp4'},
  webm:{args:['-map','0:v:0','-map','0:a:0?','-c:v','libvpx','-threads','1','-deadline','good','-cpu-used','4','-pix_fmt','yuv420p','-crf','20','-b:v','250k','-vf',boundedScale(1280),'-c:a','libopus'],ext:'webm',mime:'video/webm'},
  mp3:{args:['-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','128k'],ext:'mp3',mime:'audio/mpeg'},
  wav:{args:['-map','0:a:0','-vn','-c:a','pcm_s16le','-ar','44100','-ac','2'],ext:'wav',mime:'audio/wav'},
  'speech-long':{args:['-map','0:a:0','-vn','-c:a','pcm_s16le','-ar','16000','-ac','1'],ext:'wav',mime:'audio/wav'},
  speech:{args:['-map','0:a:0','-vn','-c:a','pcm_s16le','-ar','16000','-ac','1'],ext:'wav',mime:'audio/wav'},
  mute:{args:['-map','0:v:0','-an','-c:v','libx264','-preset','ultrafast','-crf','23','-pix_fmt','yuv420p','-vf',boundedScale(1280)],ext:'mp4',mime:'video/mp4'},
  compress:{args:[...video,'-crf',quality==='small'?'32':'27','-vf',quality==='small'?boundedScale(640):boundedScale(960)],ext:'mp4',mime:'video/mp4'},
  frame:{args:['-map','0:v:0','-an','-frames:v','1','-c:v','png','-vf',boundedScale(1280,false)],ext:'png',mime:'image/png'},
  subtitle:{args:['-map','0:s:0','-vn','-an','-c:s','srt'],ext:'srt',mime:'application/x-subrip'},
  trim:{args:[...video,'-crf','23','-vf',boundedScale(1280)],ext:'mp4',mime:'video/mp4'}
 };
 if(!Object.hasOwn(choices,operation)||!['balanced','small'].includes(quality))throw Error('无效处理选项');
 let time=['-t','120'];
 if(operation==='frame'){if(!Number.isFinite(start)||start<0||start>86400)throw Error('截图时间无效');time=['-ss',String(start),'-t','120']}
 if(operation==='trim'){if(!Number.isFinite(start)||start<0||start>86400||!Number.isFinite(duration)||duration<=0||duration>120)throw Error('裁剪时长必须大于 0 且不超过 120 秒');time=['-ss',String(start),'-t',String(duration)]}
 if(operation==='speech'||operation==='speech-long'){
  const limit=operation==='speech-long'?900:120;
  if(!Number.isFinite(speechStart)||speechStart<0||speechStart>86400||Math.abs(speechStart*1000-Math.round(speechStart*1000))>1e-6||!Number.isFinite(speechDuration)||speechDuration<0.001||speechDuration>limit||Math.abs(speechDuration*1000-Math.round(speechDuration*1000))>1e-6)throw Error('转写分段起点须在 0–86400 秒，长度须在 0.001–'+limit+' 秒，精度为毫秒');
  time=[...(speechStart?['-ss',speechStart.toFixed(3)]:[]),'-t',String(speechDuration)];
 }
 const choice=choices[operation],output='output.'+choice.ext;
 return {input,output,mime:choice.mime,args:[...common,...time,...choice.args,'-map_metadata','-1','-map_chapters','-1','-fs',String(64*1024*1024),output],filename:['speech','speech-long'].includes(operation)&&speechStart?'rhmath-'+operation+'-'+Math.round(speechStart*1000)+'ms.wav':'rhmath-'+operation+'.'+choice.ext};
}
// 必须由已通过固定资源身份核验的同源路由返回完整清单。
export function validMediaManifest(m){return !!m&&m.enabled===true&&m.release==='ffmpeg-0.12.15-core-0.12.10'&&m.wrapper==='0.12.15'&&m.core==='0.12.10'&&Number.isSafeInteger(m.wasmBytes)&&m.wasmBytes>0&&m.wasmBytes<=64*1024*1024}
