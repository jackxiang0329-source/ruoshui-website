import {isProjectTextPath} from '../latex-workbench/quick/project-search.mjs';
// Bounded, in-memory whole-project undo/redo. File/Blob values are immutable and shared by reference.
function stateWeight(state){
 if(!state)return 0;
 let bytes=4096+(String(state.source||'').length+String(state.childText||'').length)*2;
 for(const [path,file] of state.files||[])bytes+=path.length*2+(Number(file?.size)||0);
 bytes+=(JSON.stringify(state.handoff??null)?.length||0)*2;
 return bytes;
}
function sameState(a,b){
 if(a===b)return true;if(!a||!b)return false;
 for(const key of ['source','mode','engine','template','mainFile','editing','childText'])if(a[key]!==b[key])return false;
 if(JSON.stringify(a.handoff??null)!==JSON.stringify(b.handoff??null))return false;
 const af=a.files||new Map(),bf=b.files||new Map();
 if(af.size!==bf.size)return false;
 for(const [path,file] of af)if(bf.get(path)!==file)return false;
 return true;
}
export function createProjectHistory({limit=30,maxBytes=64*1024*1024,groupMs=900}={}){
 const undoStack=[],redoStack=[];let retainedBytes=0;
 const weightOf=(before,after)=>stateWeight(before)+stateWeight(after);
 function clear(){undoStack.length=0;redoStack.length=0;retainedBytes=0}
 function record(before,after,group=null,at=Date.now()){
  if(sameState(before,after))return {recorded:false,reason:'unchanged'};
  const branched=redoStack.length>0;
  for(const entry of redoStack)retainedBytes-=entry.weight;
  redoStack.length=0;
  const previous=undoStack.at(-1);
  if(!branched&&group&&previous?.group===group&&sameState(previous.after,before)&&Number.isFinite(at)&&at>=previous.at&&at-previous.at<=groupMs){
   retainedBytes-=previous.weight;
   previous.after=after;previous.at=at;previous.weight=weightOf(previous.before,after);
   retainedBytes+=previous.weight;
  }else{
   const entry={before,after,group,at,weight:weightOf(before,after)};
   undoStack.push(entry);retainedBytes+=entry.weight;
  }
  if(undoStack.at(-1)?.weight>maxBytes){clear();return {recorded:false,reason:'too-large'}}
  while(undoStack.length>limit||retainedBytes>maxBytes){
   const removed=undoStack.shift();if(removed)retainedBytes-=removed.weight;
   else break;
  }
  if(!undoStack.length){clear();return {recorded:false,reason:'too-large'}}
  return {recorded:true,reason:'recorded',undoCount:undoStack.length,redoCount:redoStack.length};
 }
 function breakGroup(){const last=undoStack.at(-1);if(last)last.group=null}
 function undo(){const entry=undoStack.pop();if(!entry)return null;entry.group=null;redoStack.push(entry);breakGroup();return entry.before}
 function redo(){const entry=redoStack.pop();if(!entry)return null;entry.group=null;undoStack.push(entry);return entry.after}
 return {record,undo,redo,clear,breakGroup,canUndo:()=>undoStack.length>0,canRedo:()=>redoStack.length>0,
  get undoCount(){return undoStack.length},get redoCount(){return redoStack.length},get retainedBytes(){return retainedBytes}};
}

// Read-only comparison of validated snapshots. A pending editor draft overrides its file
// only if its normalized text actually differs; otherwise retain original bytes.
const normalized=s=>s.replace(/\r\n?/g,'\n');
async function effectiveFiles(snapshot){
 const files=new Map(snapshot.files.map(({path,blob})=>[path,blob]));
 if(snapshot.edit){
  const {path,text}=snapshot.edit,original=files.get(path);
  if(!original)throw Error('副本草稿缺少对应附件');
  const before=new TextDecoder('utf-8',{fatal:true}).decode(await original.arrayBuffer());
  if(normalized(before)!==normalized(text)){
   const bytes=new TextEncoder().encode(text);
   files.set(path,{size:bytes.length,arrayBuffer:async()=>bytes.buffer});
  }
 }
 return files;
}
function firstChangedLine(before,after){
 const a=before.split(/\r\n|\r|\n/),b=after.split(/\r\n|\r|\n/);
 let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;
 return i===a.length&&i===b.length?null:i+1;
}
export async function compareProjectSnapshots(previous,current){
 const a=await effectiveFiles(previous),b=await effectiveFiles(current),changes=[];
 const settings=[];
 for(const key of ['mainFile','mode','engine','template'])if(previous.settings[key]!==current.settings[key])settings.push(key);
 if(JSON.stringify(previous.handoff??null)!==JSON.stringify(current.handoff??null))settings.push('handoff');
 const oldSource=previous.settings.source,newSource=current.settings.source;
 const main=oldSource===newSource?null:{firstLine:firstChangedLine(oldSource,newSource)};
 for(const path of [...new Set([...a.keys(),...b.keys()])].sort()){
  const old=a.get(path),next=b.get(path);
  if(!old){changes.push({path,kind:'added'});continue}
  if(!next){changes.push({path,kind:'removed'});continue}
  const x=new Uint8Array(await old.arrayBuffer()),y=new Uint8Array(await next.arrayBuffer());
  if(x.length===y.length&&x.every((v,i)=>v===y[i]))continue;
  let firstLine=null;
  if(isProjectTextPath(path)&&x.length<=1048576&&y.length<=1048576){
   try{const decoder=new TextDecoder('utf-8',{fatal:true});firstLine=firstChangedLine(decoder.decode(x),decoder.decode(y))}catch{}
  }
  changes.push({path,kind:'modified',firstLine});
 }
 return {main,settings,changes};
}
