// Bounded session history. Asset bytes are never mutated by the workbench.
export function createHistory(initial,{maxEntries=40,maxBytes=24*1024*1024,now=()=>Date.now()}={}){
 const limit=16384;
 function snapshot(state){
  if(!state||typeof state.code!=='string'||state.code.length>limit)throw Error('历史脚本超过字符限制');
  const a=state.asset??null;
  if(a&&(!/^reference\.(glb|obj|stl)$/.test(a.name)||!(a.bytes instanceof Uint8Array)||!a.bytes.length||a.bytes.length>8*1024*1024))throw Error('历史网格无效');
  // Assets are immutable by workbench contract; shared references avoid copying megabytes per keystroke.
  return Object.freeze({code:state.code,asset:a});
 }
 const weight=s=>s.code.length*2+(s.asset?.bytes.byteLength||0);
 const equal=(a,b)=>a.code===b.code&&a.asset===b.asset;
 if(!Number.isInteger(maxEntries)||maxEntries<1||!Number.isFinite(maxBytes)||maxBytes<1)throw Error('历史限制无效');
 let entries=[snapshot(initial)],index=0,lastEdit=null;
 function trim(){while(entries.length>1&&(entries.length>maxEntries||entries.reduce((sum,s)=>sum+weight(s),0)>maxBytes)){entries.shift();index--} }
 function record(state,{typing=false}={}){
  const next=snapshot(state),current=entries[index],t=now();
  if(equal(current,next))return false;
  const coalesce=typing&&lastEdit!==null&&t>=lastEdit&&t-lastEdit<=650&&index===entries.length-1&&index>0&&next.asset===current.asset;
  entries=entries.slice(0,index+1);
  if(coalesce)entries[index]=next;else{entries.push(next);index++}
  lastEdit=typing?t:null;trim();return true;
 }
 function move(step){const i=index+step;if(i<0||i>=entries.length)return null;index=i;lastEdit=null;return entries[index]}
 function stopTyping(){lastEdit=null}
 return {record,undo:()=>move(-1),redo:()=>move(1),stopTyping,current:()=>entries[index],status:()=>({undo:index>0,redo:index<entries.length-1,index:index+1,total:entries.length,bytes:entries.reduce((sum,s)=>sum+weight(s),0)})};
}
