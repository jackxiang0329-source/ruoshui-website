// 结构化字幕编辑快照；仅在当前页面内存，按 UTF-8 文本体积限制历史。
import {SUBTITLE_LIMIT,MAX_CUES} from './media-subtitles-core.js';
export const HISTORY_STEPS=10,HISTORY_BYTES=4*1024*1024;
export function createCueHistory(){
 const undo=[],redo=[];let bytes=0;
 const size=s=>new TextEncoder().encode(s).length;
 function clear(){undo.length=0;redo.length=0;bytes=0}
 function state(){return {undo:undo.length,redo:redo.length,bytes}}
 function record(before,after,beforeIndex,afterIndex){
  if(typeof before!=='string'||typeof after!=='string'||![beforeIndex,afterIndex].every(i=>Number.isInteger(i)&&i>=0&&i<MAX_CUES))throw Error('无效编辑历史');
  if(before===after)return false;
  const a=size(before),b=size(after);if(a>SUBTITLE_LIMIT||b>SUBTITLE_LIMIT)throw Error('编辑历史超出字幕大小限制');
  if((undo.length&&undo.at(-1).after!==before)||(redo.length&&redo.at(-1).before!==before))clear();
  for(const e of redo)bytes-=e.bytes;redo.length=0;
  const entry={before,after,beforeIndex,afterIndex,bytes:a+b};undo.push(entry);bytes+=entry.bytes;
  while(undo.length>HISTORY_STEPS||bytes>HISTORY_BYTES)bytes-=undo.shift().bytes;
  return true;
 }
 function move(current,reverse){
  const from=reverse?undo:redo,to=reverse?redo:undo,e=from.at(-1);
  if(!e)return null;
  if(current!==(reverse?e.after:e.before)){clear();throw Error('原文已变化，编辑历史已清除')}
  from.pop();to.push(e);
  return {text:reverse?e.before:e.after,index:reverse?e.beforeIndex:e.afterIndex};
 }
 return {clear,state,record,undo:current=>move(current,true),redo:current=>move(current,false)};
}
