// 编辑原始时间轴；整体偏移只在现有导出/预览阶段应用。
import {parseSubtitles,exportSubtitles,formatTime,MAX_CUES,SUBTITLE_LIMIT} from './media-subtitles-core.js';
export function editableSubtitles(source){
 const p=parseSubtitles(source);
 if(p.format==='vtt'&&(p.warnings.some(w=>!['字幕时间顺序不一致，保留原顺序','字幕存在时间重叠'].includes(w))||p.cues.some(c=>/<(?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}>/.test(c.text))))throw Error('含特殊 WebVTT 元数据或逐字时间戳；请先手动整理原文，避免丢失信息');
 return p;
}
function validate(c){
 formatTime(c.start,'srt');formatTime(c.end,'srt');
 if(c.end<=c.start)throw Error('结束时间必须晚于开始时间');
 if(typeof c.text!=='string'||!c.text.trim()||c.text.includes('\0')||c.text.includes('-->')||/\n[ \t]*\n/.test(c.text))throw Error('正文不能为空、含空行、空字符或时间轴分隔符');
 if(c.text!==c.text.trim()||c.text.includes('\r'))throw Error('正文首尾不能含多余空白或 CR 字符');
 return c;
}
export function editSubtitle(source,index,action,params={}){
 const p=editableSubtitles(source),cues=p.cues.map(c=>({...c}));
 if(!Number.isInteger(index)||index<0||index>=cues.length)throw Error('字幕序号无效');
 const c=cues[index];
 if(action==='update')cues[index]=validate({start:params.start,end:params.end,text:params.text});
 else if(action==='delete'){if(cues.length===1)throw Error('至少保留一条字幕');cues.splice(index,1);index=Math.min(index,cues.length-1)}
 else if(action==='merge'){
  const n=cues[index+1];if(!n||n.start<c.start)throw Error('没有可合并的顺序后继字幕');
  cues.splice(index,2,validate({start:c.start,end:Math.max(c.end,n.end),text:c.text+'\n'+n.text}));
 }else if(action==='split'){
  if(cues.length>=MAX_CUES||!Number.isSafeInteger(params.at)||params.at<=c.start||params.at>=c.end)throw Error('拆分时间必须严格位于本条内部，且不能超过字幕条数上限');
  const pos=params.position;
  if(!Number.isInteger(pos)||pos<=0||pos>=c.text.length||/[\uD800-\uDBFF]/.test(c.text[pos-1])&&/[\uDC00-\uDFFF]/.test(c.text[pos]))throw Error('请在正文字符之间选择有效拆分位置');
  cues.splice(index,1,validate({start:c.start,end:params.at,text:c.text.slice(0,pos).trim()}),validate({start:params.at,end:c.end,text:c.text.slice(pos).trim()}));
 }else throw Error('未知编辑操作');
 const text=exportSubtitles(cues,p.format);
 if(new TextEncoder().encode(text).length>SUBTITLE_LIMIT)throw Error('编辑后的原文超过 1 MiB');
 const round=editableSubtitles(text);
 if(JSON.stringify(round.cues)!==JSON.stringify(cues))throw Error('编辑结果无法无歧义重新解析，原文未修改');
 return {text,index,count:cues.length,warnings:round.warnings};
}
