import {editableSubtitles,editSubtitle} from './media-cue-editor-core.js';
import {formatTime,parseTime} from './media-subtitles-core.js';
const $=id=>document.getElementById(id),source=$('source'),number=$('cueNumber'),start=$('cueStart'),end=$('cueEnd'),body=$('cueText'),split=$('cueSplitTime'),status=$('cueEditStatus');
let snapshot=null,index=-1;
function reset(){snapshot=null;index=-1;for(const el of [start,end,body,split])el.value='';for(const id of ['cueUpdate','cueDelete','cueMerge','cueSplit'])$(id).disabled=true;status.textContent='请从当前原文载入条目。'}
function load(){
 reset();try{
  const p=editableSubtitles(source.value),i=Number(number.value)-1;
  if(!Number.isInteger(i)||i<0||i>=p.cues.length)throw Error('请输入 1 至 '+p.cues.length+' 的字幕序号');
  const c=p.cues[i];snapshot=source.value;index=i;start.value=formatTime(c.start,'vtt');end.value=formatTime(c.end,'vtt');body.value=c.text;split.value=formatTime(Math.floor((c.start+c.end)/2),'vtt');
  $('cueUpdate').disabled=false;$('cueDelete').disabled=p.cues.length===1;$('cueMerge').disabled=i===p.cues.length-1;$('cueSplit').disabled=false;
  status.textContent='第 '+(i+1)+' / '+p.cues.length+' 条；编辑原始时间轴，不含整体偏移。'+(p.warnings.length?' '+p.warnings.join('；'):'');
 }catch(e){status.textContent='无法载入：'+e.message}
}
function apply(action){
 try{
  if(snapshot===null||snapshot!==source.value)throw Error('原文已变化，请重新载入条目');
  const original=editableSubtitles(snapshot).cues[index];
  const changed=start.value!==formatTime(original.start,'vtt')||end.value!==formatTime(original.end,'vtt')||body.value!==original.text;
  if(action!=='update'&&changed)throw Error('请先应用本条修改，再执行拆分、合并或删除');
  const params=action==='update'?{start:parseTime(start.value,'vtt'),end:parseTime(end.value,'vtt'),text:body.value}:action==='split'?{at:parseTime(split.value,'vtt'),position:body.selectionStart}:{};
  if(action==='split'&&body.selectionStart!==body.selectionEnd)throw Error('请将光标放在拆分位置，不要选中一段文字');
  const r=editSubtitle(snapshot,index,action,params);source.value=r.text;source.dispatchEvent(new Event('input',{bubbles:true}));number.value=String(r.index+1);load();status.textContent='已更新原文，共 '+r.count+' 条；请重新应用播放器时间轴或转换导出。'+(r.warnings.length?' '+r.warnings.join('；'):'');
 }catch(e){status.textContent='编辑失败：'+e.message}
}
$('cueLoad').addEventListener('click',load);
for(const [id,action] of [['cueUpdate','update'],['cueDelete','delete'],['cueMerge','merge'],['cueSplit','split']])$(id).addEventListener('click',()=>apply(action));
source.addEventListener('input',reset);$('file').addEventListener('change',reset);$('clear').addEventListener('click',reset);number.addEventListener('input',reset);addEventListener('pagehide',reset);reset();
