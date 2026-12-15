// 本地字幕转换；文本作为数据处理，不执行标签、不请求网络。
export const SUBTITLE_LIMIT=1024*1024;
export const MAX_CUES=5000;
const MAX_TIME=100*3600000-1;
export function parseTime(value,format){
 const re=format==='srt'?/^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/:/^(?:(\d{2}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/;
 const m=re.exec(value);if(!m)throw Error('非法时间戳：'+value);
 return (Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3]))*1000+Number(m[4]);
}
export function formatTime(ms,format){
 if(!Number.isSafeInteger(ms)||ms<0||ms>MAX_TIME)throw Error('时间超出 00–99 小时范围');
 const p=(n,w=2)=>String(n).padStart(w,'0');
 return p(Math.floor(ms/3600000))+':'+p(Math.floor(ms/60000)%60)+':'+p(Math.floor(ms/1000)%60)+(format==='srt'?',':'.')+p(ms%1000,3);
}
export function parseSubtitles(input){
 if(typeof input!=='string'||new TextEncoder().encode(input).length>SUBTITLE_LIMIT)throw Error('字幕文本超过 1 MiB');
 if(input.includes('\0'))throw Error('字幕文件包含无效空字符');
 let text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(!text)throw Error('字幕为空');
 const vtt=/^WEBVTT(?:[ \t][^\n]*)?(?:\n|$)/.test(text),format=vtt?'vtt':'srt';
 let warnings=[],cues=[];
 if(vtt){const split=/\n[ \t]*\n/.exec(text);if(!split)throw Error('WebVTT 头部后须有空行及字幕');if(text.slice(0,split.index).includes('\n'))warnings.push('WebVTT 头部元数据未保留');text=text.slice(split.index+split[0].length)}
 for(const block of text.split(/\n[ \t]*\n+/)){
  const lines=block.split('\n');if(!block.trim())continue;
  if(vtt&&/^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[0])){warnings.push('已忽略 WebVTT 注释、样式或区域块');continue}
  if(cues.length>=MAX_CUES)throw Error('字幕超过 '+MAX_CUES+' 条');
  let timing=lines.shift();
  if(!timing.includes('-->')){
   if(!vtt&&!/^\d+$/.test(timing.trim()))throw Error('SRT 序号无效，第 '+(cues.length+1)+' 条');
   if(vtt)warnings.push('WebVTT 自定义标识未保留');timing=lines.shift()||'';
  }
  const m=/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(.+))?$/.exec(timing.trim());
  if(!m)throw Error('第 '+(cues.length+1)+' 条缺少合法时间轴');
  if(m[3]){if(!vtt)throw Error('SRT 时间行包含额外参数');warnings.push('WebVTT 定位参数未保留')}
  const start=parseTime(m[1],format),end=parseTime(m[2],format);
  if(end<=start)throw Error('第 '+(cues.length+1)+' 条结束时间必须晚于开始时间');
  if(!lines.length||!lines.join('\n').trim())throw Error('第 '+(cues.length+1)+' 条正文为空');
  if(lines.some(line=>line.includes('-->')))throw Error('正文含时间轴分隔符，无法无歧义转换');
  cues.push({start,end,text:lines.join('\n')});
 }
 if(!cues.length)throw Error('未找到有效字幕');
 if(cues.some((c,i)=>i>0&&c.start<cues[i-1].start))warnings.push('字幕时间顺序不一致，保留原顺序');
 let latestEnd=-1;for(const c of [...cues].sort((a,b)=>a.start-b.start)){if(c.start<latestEnd){warnings.push('字幕存在时间重叠');break}latestEnd=Math.max(latestEnd,c.end)}
 return {format,cues,warnings:[...new Set(warnings)]};
}
export function shiftSubtitles(cues,offsetMs){
 if(!Number.isSafeInteger(offsetMs)||Math.abs(offsetMs)>3600000)throw Error('偏移范围为 ±3600 秒，精度 1 毫秒');
 let dropped=0,clipped=0;const out=[];
 for(const c of cues){const start=c.start+offsetMs,end=c.end+offsetMs;if(end<=0){dropped++;continue}if(end>MAX_TIME)throw Error('偏移后超出最大时间范围');if(start<0)clipped++;out.push({...c,start:Math.max(0,start),end})}
 if(!out.length)throw Error('偏移后无有效字幕');
 return {cues:out,dropped,clipped};
}
export function exportSubtitles(cues,format){
 if(!['srt','vtt','txt'].includes(format))throw Error('未知输出格式');
 if(!cues.length)throw Error('没有可导出的字幕');
 if(format==='txt')return cues.map(c=>c.text).join('\n\n')+'\n';
 return (format==='vtt'?'WEBVTT\n\n':'')+cues.map((c,i)=>(format==='srt'?String(i+1)+'\n':'')+formatTime(c.start,format)+' --> '+formatTime(c.end,format)+'\n'+c.text).join('\n\n')+'\n';
}
export function convertSubtitles(input,format,offsetMs=0){
 const p=parseSubtitles(input);
 if(p.format==='vtt'&&(offsetMs!==0||format!=='vtt')&&p.cues.some(c=>/<(?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}>/.test(c.text)))throw Error('字幕包含逐字时间戳；当前仅支持零偏移 WebVTT 导出，请先手动移除逐字时间戳');
 const s=shiftSubtitles(p.cues,offsetMs),text=exportSubtitles(s.cues,format);
 if(new TextEncoder().encode(text).length>SUBTITLE_LIMIT*2)throw Error('输出字幕超出大小限制');
 return {text,count:s.cues.length,dropped:s.dropped,clipped:s.clipped,warnings:p.warnings,sourceFormat:p.format};
}
