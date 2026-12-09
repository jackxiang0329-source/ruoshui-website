// 正文匹配采用字面字符串；原始时间轴与整体偏移保持独立。
import {editableSubtitles} from './media-cue-editor-core.js';
import {exportSubtitles,SUBTITLE_LIMIT} from './media-subtitles-core.js';
const size=text=>new TextEncoder().encode(text).length;
function query(value){if(typeof value!=='string'||!value.length||value.length>1024||/[\r\n\0]/.test(value))throw Error('请输入 1–1024 字符的单行搜索词');return value}
export function findSubtitleText(source,term){
 term=query(term);const p=editableSubtitles(source),matches=[];let occurrences=0;
 p.cues.forEach((c,index)=>{let count=0,pos=0;while((pos=c.text.indexOf(term,pos))!==-1){count++;pos+=term.length}if(count){matches.push({index,count});occurrences+=count}});
 return {matches,occurrences};
}
export function batchSubtitle(source,action,options={}){
 const p=editableSubtitles(source);let cues=p.cues.map(c=>({...c})),changed=0,occurrences=0;
 if(action==='replace'){
  const term=query(options.term),replacement=options.replacement;
  if(typeof replacement!=='string'||replacement.length>1024||/[\r\n\0]/.test(replacement)||replacement.includes('-->'))throw Error('替换文字必须为不超过 1024 字符的单行正文');
  // 先计算展开长度，避免短词替换为长文本时分配过量内存。
  const found=findSubtitleText(source,term);occurrences=found.occurrences;
  if(term===replacement||!occurrences)return {text:source,changed:0,occurrences,count:cues.length,warnings:p.warnings};
  if(size(source)+occurrences*(size(replacement)-size(term))>SUBTITLE_LIMIT)throw Error('替换后的文本超过 1 MiB');
  for(const {index} of found.matches){const c=cues[index],text=c.text.split(term).join(replacement);if(!text.trim()||text!==text.trim()||/\n[ \t]*\n/.test(text)||text.includes('-->'))throw Error('替换会产生空正文、首尾空白或非法时间轴分隔符，原文未修改');c.text=text;changed++}
 }else if(action==='sort'){
  const indexed=cues.map((cue,index)=>({cue,index}));indexed.sort((a,b)=>a.cue.start-b.cue.start||a.index-b.index);changed=indexed.filter((item,i)=>item.index!==i).length;cues=indexed.map(x=>x.cue);
  if(!changed)return {text:source,changed,occurrences,count:cues.length,warnings:p.warnings};
 }else throw Error('未知批量操作');
 const text=exportSubtitles(cues,p.format);
 if(size(text)>SUBTITLE_LIMIT)throw Error('编辑后的原文超过 1 MiB');
 const round=editableSubtitles(text);if(JSON.stringify(round.cues)!==JSON.stringify(cues))throw Error('编辑结果无法无歧义重新解析，原文未修改');
 return {text,changed,occurrences,count:cues.length,warnings:round.warnings};
}
