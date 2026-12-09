import {previewMediaFile,previewTimeline,activePreviewCues} from './media-timeline-core.js';
import {formatTime} from './media-subtitles-core.js';
const $=id=>document.getElementById(id),file=$('previewMedia'),player=$('previewPlayer'),list=$('previewCues'),caption=$('previewCaption'),status=$('previewStatus');
let url=null,cues=[],rows=[],activeKey='',loaded=false;
function clearTimeline(){
 cues=[];rows=[];activeKey='';list.replaceChildren();caption.textContent='';$('previewTimelineStatus').textContent='字幕或偏移变更后，请重新应用时间轴。';
}
function releaseMedia(clearFile=true){
 loaded=false;player.pause();player.removeAttribute('src');player.load();if(url)URL.revokeObjectURL(url);url=null;if(clearFile)file.value='';status.textContent='';caption.textContent='';activeKey='';for(const row of rows)row.removeAttribute('aria-current');
}
function sync(){
 if(!loaded)return;
 const active=activePreviewCues(cues,player.currentTime),key=active.join(',');
 if(key===activeKey)return;
 activeKey=key;const set=new Set(active);
 for(let i=0;i<rows.length;i++)if(set.has(i))rows[i].setAttribute('aria-current','true');else rows[i].removeAttribute('aria-current');
 caption.textContent=active.map(i=>cues[i].text).join('\n\n');
}
file.addEventListener('change',()=>{
 const selected=file.files[0];releaseMedia(false);if(!selected)return;
 if(!previewMediaFile(selected)){file.value='';status.textContent='请选择支持的本地媒体文件（最多 256 MiB）。';return}
 try{url=URL.createObjectURL(selected);player.src=url;status.textContent='正在读取本地媒体元数据…';player.load()}catch{releaseMedia();status.textContent='无法打开本地媒体。'}
});
player.addEventListener('loadedmetadata',()=>{if(!url||player.currentSrc!==url)return;loaded=true;status.textContent='本地媒体已就绪；实际播放能力取决于浏览器编码支持。';activeKey='!';sync()});
player.addEventListener('error',()=>{if(!url||player.currentSrc!==url)return;releaseMedia();status.textContent='浏览器无法播放该文件，请先使用本地转码工具转换。'});
for(const name of ['timeupdate','seeking','seeked','ended'])player.addEventListener(name,sync);
$('applyTimeline').addEventListener('click',()=>{
 clearTimeline();
 try{
  const offset=$('offset');if(offset.value.trim()===''||!offset.checkValidity())throw Error('请输入有效偏移秒数');
  const result=previewTimeline($('source').value,Math.round(Number(offset.value)*1000));cues=result.cues;
  const fragment=document.createDocumentFragment();
  cues.forEach((cue,i)=>{
   const button=document.createElement('button');button.type='button';button.className='timeline-cue';button.textContent=(i+1)+' · '+formatTime(cue.start,'vtt')+' — '+formatTime(cue.end,'vtt')+'\n'+cue.text;
   button.addEventListener('click',()=>{if(!loaded){status.textContent='请先选择可播放的本地媒体。';return}if(!Number.isFinite(player.duration)||cue.start/1000>=player.duration){status.textContent='此条字幕超出可跳转的媒体时长。';return}try{player.currentTime=cue.start/1000;sync()}catch{status.textContent='当前媒体无法跳转。'}});
   rows.push(button);fragment.append(button);
  });list.append(fragment);
  $('previewTimelineStatus').textContent='已应用 '+cues.length+' 条字幕；删除 '+result.dropped+' 条，截断 '+result.clipped+' 条。'+(result.warnings.length?' '+result.warnings.join('；'):'');
  activeKey='!';sync();
 }catch(e){$('previewTimelineStatus').textContent='时间轴预览失败：'+e.message}
});
for(const name of ['source','offset'])$(name).addEventListener('input',clearTimeline);
$('file').addEventListener('change',clearTimeline);
$('clear').addEventListener('click',()=>{clearTimeline();releaseMedia()});
$('clearPreviewMedia').addEventListener('click',()=>releaseMedia());
addEventListener('pagehide',()=>{clearTimeline();releaseMedia()});
