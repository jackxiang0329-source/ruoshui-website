// 已有译文与原字幕按完全相同的时间区间配对，不推断翻译或自动错位匹配。
import {editableSubtitles} from './media-cue-editor-core.js';
import {exportSubtitles,SUBTITLE_LIMIT} from './media-subtitles-core.js';
export function mergeBilingual(source,translation,order='source-first'){
 if(!['source-first','translation-first'].includes(order))throw Error('未知双语显示顺序');
 const original=editableSubtitles(source),translated=editableSubtitles(translation);
 if(original.cues.length!==translated.cues.length)throw Error('原文与译文条数不一致，请先校准时间轴');
 const key=c=>c.start+':'+c.end;
 const byTime=new Map();
 for(const c of translated.cues){const k=key(c);if(byTime.has(k))throw Error('译文存在重复时间区间，无法唯一配对');byTime.set(k,c)}
 const seen=new Set();
 const cues=original.cues.map((c,i)=>{
  const k=key(c),match=byTime.get(k);
  if(seen.has(k))throw Error('原文存在重复时间区间，无法唯一配对');seen.add(k);
  if(!match)throw Error('第 '+(i+1)+' 条找不到完全一致的译文起止时间');
  return {...c,text:order==='source-first'?c.text+'\n'+match.text:match.text+'\n'+c.text};
 });
 const text=exportSubtitles(cues,original.format);
 if(new TextEncoder().encode(text).length>SUBTITLE_LIMIT)throw Error('双语合成结果超过 1 MiB');
 const round=editableSubtitles(text);
 if(JSON.stringify(round.cues)!==JSON.stringify(cues))throw Error('双语结果无法无歧义重新解析，原文未修改');
 return {text,changed:cues.length,count:cues.length,example:cues[0].text,warnings:[...new Set([...original.warnings,...translated.warnings,...round.warnings])]};
}
