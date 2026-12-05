(function(root){
 "use strict";
 const need=(ok,message)=>{if(!ok)throw Error(message)};
 const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 async function consume(reader,batch,onLine){
  need(batch?.schema==="rhmath-scientific-batch/1"&&Array.isArray(batch.projects)&&batch.projects.length>=1&&batch.projects.length<=16,"批次清单无效");
  const decoder=new TextDecoder("utf-8",{fatal:true});let pending="",bytes=0,index=0,good=0,failed=0,summary=null;
  const jobs=batch.projects.reduce((n,p)=>n+p.project.jobs.length,0);
  function line(text){
   need(text.length>0&&text.length<=5100000&&!summary,"批次响应行或顺序无效");
   const row=JSON.parse(text);need(plain(row),"批次响应格式无效");
   if(row.schema==="rhmath-batch-stream-error/1")throw Error(String(row.error||"批次执行异常").slice(0,300));
   if(row.schema==="rhmath-batch-summary/1"){
    need(index===batch.projects.length&&row.completedProjects===good&&row.failedProjects===failed&&row.totalProjects===index&&row.plannedJobs===jobs,"批次汇总不一致");summary=row;onLine(text+"\n",{schema:row.schema,completedProjects:good,failedProjects:failed,totalProjects:index});return;
   }
   const expected=batch.projects[index];need(expected&&row.schema==="rhmath-batch-project/1"&&row.index===index+1&&row.id===expected.id&&typeof row.projectSha256==="string"&&/^[a-f0-9]{64}$/.test(row.projectSha256)&&["completed","failed"].includes(row.status),"批次项目顺序或标识不一致");
   if(row.status==="completed"){
    need(row.result?.schema==="rhmath-scientific-project-result/1"&&row.result.projectSha256===row.projectSha256&&row.result.failedStep===null&&row.result.completedSteps===expected.project.jobs.length,"项目完成记录不一致");good++;
   }else failed++;
   index++;onLine(text+"\n",{schema:row.schema,index,id:row.id,status:row.status,error:row.status==="failed"?String(row.error||row.result?.steps?.at(-1)?.error||"项目未完成").slice(0,300):""});
  }
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;need(bytes<=82000000,"批次响应超过总预算");pending+=decoder.decode(value,{stream:true});let at;while((at=pending.indexOf("\n"))>=0){line(pending.slice(0,at));pending=pending.slice(at+1)}need(pending.length<=5100000,"批次响应行超过预算")}
   pending+=decoder.decode();need(pending.length===0&&summary!==null,"连接中断或缺少完整汇总；已接收的完整项目仍可保存");return summary;
  }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 }
 const api={consume};if(typeof module==="object"&&module.exports)module.exports=api;else root.RHMathBatchStream=api;
})(globalThis);
