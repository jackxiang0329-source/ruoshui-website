import {editableSubtitles,editSubtitle} from './media-cue-editor-core.js';
import {findSubtitleText,batchSubtitle} from './media-cue-batch.js';
import {mergeBilingual} from './media-cue-bilingual.js';
import {createCueHistory} from './media-cue-history.js';
import {formatTime,parseTime} from './media-subtitles-core.js';
const $=id=>document.getElementById(id),source=$('source'),number=$('cueNumber'),start=$('cueStart'),end=$('cueEnd'),body=$('cueText'),split=$('cueSplitTime'),status=$('cueEditStatus');
let snapshot=null,index=-1,publishing=false,batchDraft=null;
const history=createCueHistory();
function historyControls(){const h=history.state();$('cueUndo').disabled=!h.undo;$('cueRedo').disabled=!h.redo;$('cueHistoryStatus').textContent='可撤销 '+h.undo+' 步，可重做 '+h.redo+' 步。'}
function resetBatch(){batchDraft=null;$('cueBilingualExample').textContent='';$('cueBatchApply').disabled=true;$('cueBatchStatus').textContent='请先搜索或预览批量操作。'}
function resetHistory(){history.clear();reset();resetBatch();historyControls()}
function dirty(){if(snapshot===null)return false;const c=editableSubtitles(snapshot).cues[index];return start.value!==formatTime(c.start,'vtt')||end.value!==formatTime(c.end,'vtt')||body.value!==c.text}
function publish(text,i){
 publishing=true;try{source.value=text;source.dispatchEvent(new Event('input',{bubbles:true}))}finally{publishing=false}
 number.value=String(i+1);load();resetBatch();historyControls();
}
function restore(reverse){
 try{
  if(dirty())throw Error('请先应用本条修改或重新载入，再恢复历史');
  const r=reverse?history.undo(source.value):history.redo(source.value);
  if(!r)return;
  publish(r.text,r.index);status.textContent=(reverse?'已撤销':'已重做')+'；请重新应用播放器时间轴或转换导出。';
 }catch(e){status.textContent='恢复失败：'+e.message}finally{historyControls()}
}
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
  const r=editSubtitle(snapshot,index,action,params);if(!history.record(snapshot,r.text,index,r.index)){status.textContent='原文无变化。';return}publish(r.text,r.index);status.textContent='已更新原文，共 '+r.count+' 条；请重新应用播放器时间轴或转换导出。'+(r.warnings.length?' '+r.warnings.join('；'):'');
 }catch(e){status.textContent='编辑失败：'+e.message}
}
function searchBatch(){
 resetBatch();try{const r=findSubtitleText(source.value,$('cueFind').value);$('cueBatchStatus').textContent='匹配 '+r.matches.length+' 条字幕，共 '+r.occurrences+' 处。'+(r.matches.length?' 序号：'+r.matches.slice(0,30).map(x=>x.index+1).join('、')+(r.matches.length>30?'…':''):'')}catch(e){$('cueBatchStatus').textContent='搜索失败：'+e.message}
}
function previewBatch(action){
 resetBatch();try{if(dirty())throw Error('请先应用本条修改或重新载入');const before=source.value,options=action==='calibrate'?Object.fromEntries(['sourceA','sourceB','targetA','targetB'].map(k=>[k,parseTime($('cueCal'+k).value,'vtt')])):{term:$('cueFind').value,replacement:$('cueReplacement').value},r=batchSubtitle(before,action,options);if(!r.changed){$('cueBatchStatus').textContent='没有需要修改的条目。';return}batchDraft={before,r};$('cueBatchApply').disabled=false;$('cueBatchStatus').textContent='预计修改 '+r.changed+' 条'+(action==='replace'?'，替换 '+r.occurrences+' 处':action==='calibrate'?'，倍率 '+r.calibration.ratio.toFixed(6)+'，最大偏移 '+r.calibration.maxShift+' 毫秒；第 '+(r.calibration.example.index+1)+' 条起点 '+formatTime(r.calibration.example.before,'vtt')+' → '+formatTime(r.calibration.example.after,'vtt'):'')+'；确认后才更新原文。'}catch(e){$('cueBatchStatus').textContent='预览失败：'+e.message}
}
function previewBilingual(){
 resetBatch();try{
  if(dirty())throw Error('请先应用本条修改或重新载入');
  const before=source.value,r=mergeBilingual(before,$('cueTranslation').value,$('cueLanguageOrder').value);
  batchDraft={before,r};$('cueBatchApply').disabled=false;
  $('cueBatchStatus').textContent='匹配 '+r.count+' 条双语字幕；确认后才更新原文。'+(r.warnings.length?' '+r.warnings.join('；'):'');
  $('cueBilingualExample').textContent=r.example;
 }catch(e){$('cueBatchStatus').textContent='双语预览失败：'+e.message}
}
function clearBilingual(){$('cueTranslation').value='';$('cueLanguageOrder').value='source-first';resetBatch()}
function applyBatch(){
 try{if(!batchDraft||batchDraft.before!==source.value)throw Error('预览已失效，请重新预览');if(dirty())throw Error('请先应用本条修改或重新载入');const {before,r}=batchDraft;const i=index>=0?index:0;if(!history.record(before,r.text,i,0))return;publish(r.text,0);$('cueBatchStatus').textContent='已应用批量编辑，修改 '+r.changed+' 条；可撤销，请重新预览或导出。'}catch(e){resetBatch();$('cueBatchStatus').textContent='应用失败：'+e.message}
}
$('cueTranslation').addEventListener('input',resetBatch);$('cueLanguageOrder').addEventListener('change',resetBatch);
$('cueBilingualPreview').addEventListener('click',previewBilingual);$('file').addEventListener('change',clearBilingual);$('clear').addEventListener('click',clearBilingual);addEventListener('pagehide',clearBilingual);
$('cueFind').addEventListener('input',resetBatch);$('cueReplacement').addEventListener('input',resetBatch);
for(const k of ['sourceA','sourceB','targetA','targetB'])$('cueCal'+k).addEventListener('input',resetBatch);
$('cueCalPreview').addEventListener('click',()=>previewBatch('calibrate'));
$('cueSearch').addEventListener('click',searchBatch);$('cueReplacePreview').addEventListener('click',()=>previewBatch('replace'));$('cueSortPreview').addEventListener('click',()=>previewBatch('sort'));$('cueBatchApply').addEventListener('click',applyBatch);
$('cueLoad').addEventListener('click',load);
for(const [id,action] of [['cueUpdate','update'],['cueDelete','delete'],['cueMerge','merge'],['cueSplit','split']])$(id).addEventListener('click',()=>apply(action));
$('cueUndo').addEventListener('click',()=>restore(true));$('cueRedo').addEventListener('click',()=>restore(false));
source.addEventListener('input',()=>{if(publishing)reset();else resetHistory()});$('file').addEventListener('change',resetHistory);$('clear').addEventListener('click',resetHistory);number.addEventListener('input',reset);addEventListener('pagehide',resetHistory);resetHistory();
