import {parseNativeStatus} from './gameanything-status.mjs';
export const REPLAY_LIMIT=100*1024*1024,NOTE_LIMIT=50;
export function compareNativeStatuses(beforeRaw,afterRaw){
 const before=parseNativeStatus(beforeRaw),after=parseNativeStatus(afterRaw);
 for(const s of [before,after]){
  if(!s.exists||!s.build||s.problems.length||s.counts.unknown||s.groups.items.some(r=>!r.id.trim()||!r.text.trim()))throw Error('两份状态必须存在、标记版本且需求编号和状态有效');
 }
 if(before.build===after.build)throw Error('请选择不同版本；无法判断同版本先后');
 const a=new Map(before.groups.items.map(r=>[r.id,r])),b=new Map(after.groups.items.map(r=>[r.id,r])),changes=[];
 for(const id of new Set([...a.keys(),...b.keys()])){
  const old=a.get(id),next=b.get(id);
  const type=!old?'added':!next?'removed':old.text!==next.text?'definition_changed':old.state===next.state?'unchanged':old.state==='done'?'potential_regression':next.state==='done'?'reported_done':'state_changed';
  if(type!=='unchanged')changes.push({id,type,before:old?{text:old.text,state:old.state}:null,after:next?{text:next.text,state:next.state}:null});
 }
 const counts=Object.fromEntries(['added','removed','definition_changed','potential_regression','reported_done','state_changed'].map(k=>[k,changes.filter(r=>r.type===k).length]));
 return {before:before.build,after:after.build,counts,changes,warning:'按用户选择的先后顺序及需求编号比较；不验证是否为同一项目、真实时间顺序或构建结果。'};
}
export function replayTimestamp(seconds){
 if(!Number.isFinite(seconds)||seconds<0||seconds>86400)throw Error('录像时间须在0—86400秒');
 const ms=Math.round(seconds*1000),h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
 return [h,m,s].map(v=>String(v).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0');
}
export function validateReplayNote(note){
 if(!note||typeof note!=='object'||typeof note.build!=='string'||!note.build.trim()||note.build.length>100||/[\x00-\x1f\x7f]/.test(note.build)||!['high','medium','low','observation'].includes(note.severity)||typeof note.text!=='string'||!note.text.trim()||note.text.length>2000)throw Error('请选择版本、严重性并填写1—2000字反馈');
 replayTimestamp(note.seconds);
 return {build:note.build.trim(),seconds:Math.round(note.seconds*1000)/1000,severity:note.severity,text:note.text};
}
export function exportReplayNotes(notes){
 if(!Array.isArray(notes)||!notes.length||notes.length>NOTE_LIMIT)throw Error('反馈须为1—50条');
 const clean=notes.map(validateReplayNote);
 return ['GameAnything 本机录像反馈','时间点对应用户本次选择的录像；不是独立测试证明。','',...clean.map((n,i)=>[String(i+1)+'. 版本 '+n.build+' | '+replayTimestamp(n.seconds)+' | '+({high:'严重',medium:'中等',low:'轻微',observation:'观察'}[n.severity]),n.text].join('\n'))].join('\n\n');
}
