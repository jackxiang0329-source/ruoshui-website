'use strict';
function createExperimentTools(){
 const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),need=(v,m)=>{if(!v)throw Error(m)},finite=v=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e12,clone=v=>JSON.parse(JSON.stringify(v)),canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":plain(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
 function expand(job,parameter,values,existing=0){
  need(plain(job)&&job.schema==="rhmath-external-job/1"&&plain(job.parameters)&&Object.hasOwn(job.parameters,parameter)&&finite(job.parameters[parameter]),"扫描参数必须是当前任务的有限数值字段");
  need(!Object.values(job.parameters).some(v=>plain(v)),"参数扫描仅支持无前序引用的独立任务");
  need(Number.isSafeInteger(existing)&&existing>=0&&existing<=6&&Array.isArray(values)&&values.length>=2&&values.length+existing<=8&&values.every(finite)&&new Set(values).size===values.length,"请输入2–8个不同有限数值，且项目总数不超过8");
  const jobs=values.map(v=>{const j=clone(job);Object.defineProperty(j.parameters,parameter,{value:v,enumerable:true,writable:true,configurable:true});return j});
  need(Array.from(JSON.stringify({schema:"rhmath-scientific-project/1",jobs}),c=>c.codePointAt(0)).reduce((n,x)=>n+(x<=0x7f?1:x<=0x7ff?2:x<=0xffff?3:4),0)<=1_100_000,"扫描项目超出 UTF-8 输入预算");return jobs;
 }
 function compare(record,parameter,path){
  need(plain(record)&&record.schema==="rhmath-scientific-project-result/1"&&Array.isArray(record.steps)&&record.steps.length>=2&&record.steps.length<=8&&typeof record.projectJson==="string","需要至少两个已执行或失败的项目步骤");
  need(typeof parameter==="string"&&parameter.length>0&&parameter.length<=100&&Array.isArray(path)&&path.length>=1&&path.length<=12&&path.every(x=>Number.isSafeInteger(x)&&x>=0||typeof x==="string"&&x.length>0&&x.length<=100&&!["__proto__","constructor","prototype"].includes(x)),"比较路径无效");
  const plan=JSON.parse(record.projectJson);need(plain(plan)&&Array.isArray(plan.jobs)&&plan.jobs.length>=record.steps.length&&plan.jobs.length<=8,"原始计划无效");
  let baseline=null;const rows=[];
  for(const [i,j] of plan.jobs.entries()){
   need(plain(j)&&plain(j.parameters)&&Object.hasOwn(j.parameters,parameter)&&finite(j.parameters[parameter])&&!Object.values(j.parameters).some(v=>plain(v)),"所有任务必须是独立数值扫描任务");
   const base=clone(j);delete base.parameters[parameter];const key=canonical(base);if(baseline===null)baseline=key;else need(key===baseline,"比较要求同一算法且仅指定参数不同");
   const step=record.steps[i];let metric=null,status=step?.status??"not-run";
   if(step){need(step.index===i+1&&["completed","failed"].includes(status),"步骤顺序或状态无效");if(status==="completed"){const actual=JSON.parse(step.jobJson),r=JSON.parse(step.resultJson);need(canonical(actual)===canonical(j)&&r.status==="completed"&&r.operation===j.operation&&r.engine===j.engine,"实际执行与计划不匹配");let x=r.result;for(const part of path){if(Number.isSafeInteger(part)){need(Array.isArray(x)&&part<x.length,"指标索引无效");x=x[part]}else{need(plain(x)&&Object.hasOwn(x,part),"指标字段不存在");x=x[part]}}need(typeof x==="number"&&Number.isFinite(x),"指标必须是有限数值");metric=x}}
   rows.push({step:i+1,parameter:j.parameters[parameter],metric,status});
  }
  need(new Set(rows.map(r=>r.parameter)).size===rows.length,"扫描参数值重复");
  need(rows.some(r=>r.status==="completed"),"没有已完成的数值结果");
  return {rows,csv:["step,parameter,metric,status",...rows.map(r=>[r.step,r.parameter,r.metric??"",r.status].join(","))].join("\n")+"\n",scope:"仅比较独立同算法单参数扫描，结果不代表因果关系、敏感性证明或全局最优。"};
 }
 return Object.freeze({expand,compare});
}
Object.defineProperty(globalThis,'RHMathExperiments',{value:createExperimentTools(),writable:false,configurable:false});
