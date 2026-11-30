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
  redoStack.length=0;
  const previous=undoStack.at(-1);
  if(group&&previous?.group===group&&Number.isFinite(at)&&at>=previous.at&&at-previous.at<=groupMs){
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
 function undo(){const entry=undoStack.pop();if(!entry)return null;redoStack.push(entry);return entry.before}
 function redo(){const entry=redoStack.pop();if(!entry)return null;undoStack.push(entry);return entry.after}
 return {record,undo,redo,clear,canUndo:()=>undoStack.length>0,canRedo:()=>redoStack.length>0,
  get undoCount(){return undoStack.length},get redoCount(){return redoStack.length},get retainedBytes(){return retainedBytes}};
}
