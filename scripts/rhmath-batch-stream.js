(function(root){
 "use strict";
 const need=(ok,message)=>{if(!ok)throw Error(message)};
 const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 async function consume(reader,batch,onLine){
  need(batch?.schema==="rhmath-scientific-batch/1"&&Array.isArray(batch.projects)&&batch.projects.length>=1&&batch.projects.length<=16,"批次清单无效");
  const decoder=new TextDecoder("utf-8",{fatal:true});let fragments=[],lineBytes=0,bytes=0,index=0,good=0,failed=0,summary=null,summaryText=null;
  const jobs=batch.projects.reduce((n,p)=>n+p.project.jobs.length,0);
  function line(text){
   need(text.length>0&&!summary,"批次响应行或顺序无效");
   const row=JSON.parse(text);need(plain(row),"批次响应格式无效");
   if(row.schema==="rhmath-batch-stream-error/1")throw Error(String(row.error||"批次执行异常").slice(0,300));
   if(row.schema==="rhmath-batch-summary/1"){
    need(index===batch.projects.length&&row.completedProjects===good&&row.failedProjects===failed&&row.totalProjects===index&&row.plannedJobs===jobs,"批次汇总不一致");summary=row;summaryText=text;return;
   }
   const expected=batch.projects[index];need(expected&&row.schema==="rhmath-batch-project/1"&&row.index===index+1&&row.id===expected.id&&typeof row.projectSha256==="string"&&/^[a-f0-9]{64}$/.test(row.projectSha256)&&["completed","failed"].includes(row.status),"批次项目顺序或标识不一致");
   if(row.status==="completed"){
    need(row.result?.schema==="rhmath-scientific-project-result/1"&&row.result.projectSha256===row.projectSha256&&row.result.failedStep===null&&row.result.completedSteps===expected.project.jobs.length,"项目完成记录不一致");good++;
   }else failed++;
   index++;onLine(text+"\n",{schema:row.schema,index,id:row.id,status:row.status,error:row.status==="failed"?String(row.error||row.result?.steps?.at(-1)?.error||"项目未完成").slice(0,300):""});
  }
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    bytes+=value.byteLength;need(bytes<=82000000,"批次响应超过总预算");
    let start=0;
    while(start<value.length){
     const at=value.indexOf(10,start),end=at<0?value.length:at+1;
     lineBytes+=end-start;need(lineBytes<=5100000,"批次响应行超过预算");
     need(!summary,"批次响应行或顺序无效");
     const decoded=decoder.decode(value.subarray(start,at<0?end:at),{stream:at<0});
     if(decoded)fragments.push(decoded);
     if(at>=0){const complete=fragments.join("");fragments=[];lineBytes=0;line(complete)}
     start=end;
    }
   }
   decoder.decode();need(lineBytes===0&&summary!==null,"连接中断或缺少完整汇总；已接收的完整项目仍可保存");
   onLine(summaryText+"\n",{schema:summary.schema,completedProjects:good,failedProjects:failed,totalProjects:index});return summary;
  }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 }
 function metricPath(root,path){
  let x=root;for(const k of path){if(typeof k==="number"){if(!Array.isArray(x)||k>=x.length)return undefined}else if(!plain(x)||!Object.hasOwn(x,k))return undefined;x=x[k]}return typeof x==="number"&&Number.isFinite(x)?x:undefined;
 }
 function csvCell(value){if(value===null||value===undefined)return "";if(typeof value==="number"&&Number.isFinite(value))return String(value);let s=String(value);if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 async function compare(batch,parts,step,path,parameters=[]){
  need(batch?.schema==="rhmath-scientific-batch/1"&&Array.isArray(batch.projects)&&batch.projects.length>=1&&batch.projects.length<=16,"批次无效");
  need(Number.isSafeInteger(step)&&step>=1&&step<=8&&Array.isArray(path)&&path.length>=1&&path.length<=12&&path.every(k=>Number.isSafeInteger(k)&&k>=0||typeof k==="string"&&k.length>=1&&k.length<=100&&!["__proto__","constructor","prototype"].includes(k)),"指标路径或步骤无效");
  need(Array.isArray(parameters)&&parameters.length<=4&&new Set(parameters).size===parameters.length&&parameters.every(k=>typeof k==="string"&&k.length>0&&k.length<=100&&!["__proto__","constructor","prototype"].includes(k)),"参数列无效");
  need(Array.isArray(parts)&&parts.length<=17,"结果行数超限");const rows=[];let good=0,failed=0,summary=false;
  for(const part of parts){need(part.size<=5100000,"结果行超过预算");const raw=await part.text(),record=JSON.parse(raw);need(plain(record)&&!summary,"结果记录或顺序无效");
   if(record.schema==="rhmath-batch-summary/1"){
    need(rows.length===batch.projects.length&&record.completedProjects===good&&record.failedProjects===failed&&record.totalProjects===rows.length&&record.plannedJobs===batch.projects.reduce((n,p)=>n+p.project.jobs.length,0),"结果汇总不一致");summary=true;continue;
   }
   const p=batch.projects[rows.length];need(p&&record.schema==="rhmath-batch-project/1"&&record.index===rows.length+1&&record.id===p.id&&["completed","failed"].includes(record.status),"结果项目顺序或状态不一致");
   if(record.status==="completed")good++;else failed++;
   const planned=p.project.jobs[step-1],resultStep=record.result?.steps?.[step-1];let job=planned,r=null,status="not-run";
   if(resultStep?.status==="completed"){const j=JSON.parse(resultStep.jobJson),result=JSON.parse(resultStep.resultJson);need(j.operation===planned?.operation&&j.engine===planned?.engine&&result.operation===j.operation&&result.engine===j.engine&&result.status==="completed","结果与计划不一致");job=j;r=result.result;status="missing-metric"}
   else if(resultStep?.status==="failed"||record.status==="failed"&&!record.result)status="failed";
   const metric=metricPath(r,path);if(metric!==undefined)status="completed";
   const values=parameters.map(k=>{const v=job?.parameters&&Object.hasOwn(job.parameters,k)?job.parameters[k]:null;return typeof v==="string"||typeof v==="number"&&Number.isFinite(v)?v:null});rows.push({id:p.id,operation:job?.operation||"",values,metric:metric??null,status});
  }
  for(let i=rows.length;i<batch.projects.length;i++){const p=batch.projects[i],job=p.project.jobs[step-1];rows.push({id:p.id,operation:job?.operation||"",values:parameters.map(k=>{const v=job?.parameters&&Object.hasOwn(job.parameters,k)?job.parameters[k]:null;return typeof v==="string"||typeof v==="number"&&Number.isFinite(v)?v:null}),metric:null,status:"not-run"})}
  const csv=[["project_id","operation",...parameters,"metric","status"],...rows.map(r=>[r.id,r.operation,...r.values,r.metric,r.status])].map(r=>r.map(csvCell).join(",")).join("\n")+"\n";
  return {rows,csv,completed:rows.filter(r=>r.status==="completed").length};
 }
 function parseCheckpoint(text){
  const encoder=new TextEncoder();need(typeof text==="string"&&text.length<=8000000&&encoder.encode(text).length<=8000000,"断点超过8 MB，请使用命令行恢复");
  const lines=text.split("\n"),tail=lines.pop();need(lines.length>=1&&lines.length<=17,"断点完整记录数无效");
  const rows=[],ids=new Set();let good=0,failed=0,summary=false;
  for(const line of lines){
   need(line.length>0&&encoder.encode(line).length+1<=5100000,"断点行超限");
   const r=JSON.parse(line);need(plain(r)&&!summary,"断点记录格式或顺序无效");
   if(r.schema==="rhmath-batch-summary/1"){
    need(rows.length>0&&r.completedProjects===good&&r.failedProjects===failed&&r.totalProjects===rows.length&&Number.isSafeInteger(r.plannedJobs)&&r.plannedJobs>=rows.length&&r.plannedJobs<=Math.min(32,rows.length*8),"断点汇总不一致");summary=true;
   }else{
    need(rows.length<16&&r.schema==="rhmath-batch-project/1"&&r.index===rows.length+1&&typeof r.id==="string"&&r.id.length>0&&!ids.has(r.id)&&typeof r.projectSha256==="string"&&/^[a-f0-9]{64}$/.test(r.projectSha256)&&["completed","failed"].includes(r.status),"断点项目顺序或标识不一致");
    ids.add(r.id);
    if(r.status==="completed"){
     const v=r.result;need(plain(v)&&v.schema==="rhmath-scientific-project-result/1"&&v.projectSha256===r.projectSha256&&v.failedStep===null&&Number.isSafeInteger(v.completedSteps)&&v.completedSteps>=1&&v.completedSteps<=8,"断点完成记录不一致");good++;
    }else failed++;
   }
   rows.push(r);
  }
  need(!summary||tail==="","断点汇总后存在额外内容");
  return rows
 }
 const api={consume,compare,parseCheckpoint};if(typeof module==="object"&&module.exports)module.exports=api;else root.RHMathBatchStream=api;
})(globalThis);
