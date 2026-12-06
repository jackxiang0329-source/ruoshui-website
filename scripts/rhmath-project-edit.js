'use strict';
// Shared project graph editor. Task positions are presentation, never identity.
function createProjectEdit(){
 const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),need=(v,m)=>{if(!v)throw Error(m)},clone=v=>JSON.parse(JSON.stringify(v));
 const keys=(v,k)=>plain(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
 const safe=k=>typeof k==="string"&&k.length>0&&k.length<=100&&!["__proto__","constructor","prototype"].includes(k);
 function validateValue(v,depth=0){
  need(depth<=8,"参数嵌套过深");
  if(typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e30)return;
  if(typeof v==="string"&&v.length<=100000)return;
  if(Array.isArray(v)&&v.length<=8192){for(const x of v)validateValue(x,depth+1);return}
  throw Error("参数必须为有界实数、字符串或数组");
 }
 function inspect(jobs){
  need(Array.isArray(jobs)&&jobs.length<=8,"项目最多8项任务");const edges=[];
  for(const [i,j] of jobs.entries()){
   need(keys(j,["schema","engine","operation","parameters"])&&j.schema==="rhmath-external-job/1"&&typeof j.engine==="string"&&typeof j.operation==="string"&&plain(j.parameters),"任务结构无效");
   for(const [key,v] of Object.entries(j.parameters)){
    if(!plain(v)){validateValue(v);continue}
    need(safe(key)&&keys(v,["$ref"])&&keys(v.$ref,["step","path"]),"引用结构无效");
    const {step,path}=v.$ref;
    need(Number.isSafeInteger(step)&&step>=1&&step<=i&&Array.isArray(path)&&path.length>=1&&path.length<=12&&path.every(k=>Number.isSafeInteger(k)&&k>=0||safe(k)),"引用必须指向前序任务");
    edges.push({from:step-1,to:i,parameter:key,path:clone(path)});
   }
  }
  return edges;
 }
 function transform(jobs,order){
  const edges=inspect(jobs);
  need(Array.isArray(order)&&order.length<=jobs.length&&order.every(i=>Number.isSafeInteger(i)&&i>=0&&i<jobs.length)&&new Set(order).size===order.length,"任务顺序无效");
  const indices=new Map(order.map((old,i)=>[old,i]));
  const out=order.map(i=>clone(jobs[i]));
  for(const e of edges){
   if(!indices.has(e.to))continue;
   need(indices.has(e.from),"该任务被后续步骤引用；请先移除引用或依赖任务");
   const a=indices.get(e.from),b=indices.get(e.to);
   need(a<b,"调整顺序将使引用指向未来步骤");
   out[b].parameters[e.parameter].$ref.step=a+1;
  }
  inspect(out);
  return out;
 }
 function move(jobs,from,to){
  need(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from>=0&&to>=0&&from<jobs.length&&to<jobs.length,"移动位置无效");
  const order=jobs.map((_,i)=>i);order.splice(to,0,order.splice(from,1)[0]);return transform(jobs,order);
 }
 function remove(jobs,index){
  need(Number.isSafeInteger(index)&&index>=0&&index<jobs.length,"删除位置无效");return transform(jobs,jobs.map((_,i)=>i).filter(i=>i!==index));
 }
 function replace(jobs,index,job){
  inspect(jobs);need(Number.isSafeInteger(index)&&index>=0&&index<jobs.length,"编辑位置无效");
  need(job?.operation===jobs[index].operation&&job?.engine===jobs[index].engine,"编辑只允许修改同一算法参数；更换算法请新增任务");
  const out=clone(jobs);out[index]=clone(job);inspect(out);return out;
 }
 function manifest(jobs){const edges=inspect(jobs);need(jobs.length>0,"项目不能为空");return {schema:edges.length?"rhmath-scientific-project/2":"rhmath-scientific-project/1",jobs:clone(jobs)}}
 return Object.freeze({inspect,move,remove,replace,manifest,validateValue});
}
Object.defineProperty(globalThis,"RHMathProjectEdit",{value:createProjectEdit(),writable:false,configurable:false});
