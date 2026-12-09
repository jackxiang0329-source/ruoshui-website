// 本地预览时间轴；正文始终作为纯文本，不执行字幕标签。
import {parseSubtitles,shiftSubtitles,MAX_CUES} from './media-subtitles-core.js';
export const MAX_PREVIEW_MEDIA_BYTES=256*1024*1024;
export function previewMediaFile(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_PREVIEW_MEDIA_BYTES)return false;
 return typeof file.name==='string'&&/\.(?:mp4|m4v|webm|mov|ogg|ogv|mp3|m4a|wav|opus|flac)$/i.test(file.name);
}
export function previewTimeline(input,offsetMs=0){
 const p=parseSubtitles(input);
 if(p.format==='vtt'&&offsetMs!==0&&p.cues.some(c=>/<(?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}>/.test(c.text)))throw Error('逐字时间戳字幕暂不支持偏移预览');
 const shifted=shiftSubtitles(p.cues,offsetMs);
 // 保持字幕原顺序；重叠时展示多条。逐字标记及样式按原文显示。
 return {cues:shifted.cues,warnings:p.warnings,dropped:shifted.dropped,clipped:shifted.clipped};
}
export function activePreviewCues(cues,seconds){
 if(!Array.isArray(cues)||cues.length>MAX_CUES||!Number.isFinite(seconds)||seconds<0)return [];
 const ms=seconds*1000;
 const out=[];
 for(let i=0;i<cues.length;i++)if(cues[i].start<=ms&&ms<cues[i].end)out.push(i);
 return out;
}
