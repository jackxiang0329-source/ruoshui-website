// Bounded deterministic scientific statistics and multi-factor grouped summaries.
// No model-supplied formula evaluation, external data, or silent removal of missing observations.
function shape(v,keys){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error('统计任务字段无效。')}
const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
function column(value,width){if(!Number.isSafeInteger(value)||value<1||value>width)throw Error('统计列号无效。');return value-1}
function sample(values,min=1){if(values.length<min||values.length>199||values.some(v=>!numeric(v)))throw Error('统计要求完整有限数值样本，不自动删除缺失值。');return values}
function moments(v){
 const n=v.length,mean=v.reduce((a,b)=>a+b,0)/n;
 const ss=v.reduce((s,x)=>s+(x-mean)**2,0);
 return {n,mean,ss};
}
function quantile(sorted,p){const h=(sorted.length-1)*p,i=Math.floor(h);return sorted[i]+(sorted[Math.min(i+1,sorted.length-1)]-sorted[i])*(h-i)}
function checked(rows){if(rows.length>200||rows.some(r=>r.some(v=>typeof v==='number'&&(!Number.isFinite(v)||Math.abs(v)>1e12))))throw Error('统计结果超出工作簿数值或行数范围。');return rows}
export function researchRows(rows,task){
 if(!Array.isArray(rows)||rows.length<2||rows.length>200||!Array.isArray(rows[0]))throw Error('统计源数据范围无效。');
 const width=rows[0].length;
 if(!width||width>20||rows.some(r=>!Array.isArray(r)||r.length!==width))throw Error('统计源列数不一致。');
 const data=rows.slice(1),label=c=>{const v=rows[0][c];if(typeof v!=='string'||!v.trim()||v.length>100)throw Error('统计源列名无效。');return v};
 if(task?.kind==='summary'){
  shape(task,['kind','columns']);if(!Array.isArray(task.columns)||!task.columns.length||task.columns.length>8||new Set(task.columns).size!==task.columns.length)throw Error('统计列数无效。');
  return checked([['变量','样本数','均值','样本方差','样本标准差','最小值','第一四分位','中位数','第三四分位','最大值','标准误'],...task.columns.map(i=>{
   const c=column(i,width),v=sample(data.map(r=>r[c]),2).sort((a,b)=>a-b),{n,mean,ss}=moments(v),variance=ss/(n-1);
   return [label(c),n,mean,variance,Math.sqrt(variance),v[0],quantile(v,.25),quantile(v,.5),quantile(v,.75),v.at(-1),Math.sqrt(variance/n)];
  })]);
 }
 if(task?.kind==='regression'||task?.kind==='correlation'){
  shape(task,['kind','x','y']);const a=column(task.x,width),b=column(task.y,width);if(a===b)throw Error('需要两个不同变量。');
  const x=sample(data.map(r=>r[a]),3),y=sample(data.map(r=>r[b]),3),mx=moments(x),my=moments(y);
  if(mx.ss===0||my.ss===0)throw Error('常量变量无法计算相关系数。');
  const xy=x.reduce((s,v,i)=>s+(v-mx.mean)*(y[i]-my.mean),0),r=Math.max(-1,Math.min(1,xy/Math.sqrt(mx.ss*my.ss))),slope=xy/mx.ss,intercept=my.mean-slope*mx.mean;
  const head=[['指标','结果'],['自变量',label(a)],['因变量',label(b)],['配对样本数',x.length],['Pearson r',r],['样本协方差',xy/(x.length-1)]];
  if(task.kind==='correlation')return checked(head);
  const sse=x.reduce((s,v,i)=>s+(y[i]-(my.mean+slope*(v-mx.mean)))**2,0);
  return checked([...head,['OLS 斜率',slope],['截距',intercept],['决定系数 R²',Math.max(0,Math.min(1,1-sse/my.ss))],['残差平方和',sse],['残差标准误',Math.sqrt(sse/(x.length-2))],['范围','含截距单变量线性回归；未检验模型假设，不提供因果或显著性结论']]);
 }
 if(task?.kind==='group'){
  shape(task,['kind','groups','value','aggregation']);
  if(!Array.isArray(task.groups)||task.groups.length<1||task.groups.length>3||new Set(task.groups).size!==task.groups.length||!['sum','mean','count','min','max','std'].includes(task.aggregation))throw Error('分组汇总配置无效。');
  const groups=task.groups.map(c=>column(c,width)),vcol=column(task.value,width);if(groups.includes(vcol))throw Error('分组列与数值列必须不同。');
  const buckets=new Map();
  for(const row of data){
   const key=groups.map(c=>{const v=row[c];if(typeof v==='string'&&v.trim()&&v.length<=100||numeric(v)||typeof v==='boolean')return v;throw Error('分组字段必须为非空原始标量。')});
   const v=row[vcol];if(!numeric(v))throw Error('汇总数值必须为有限原始数值。');
   const id=JSON.stringify(key);if(!buckets.has(id))buckets.set(id,{key,values:[]});buckets.get(id).values.push(v);
  }
  if(buckets.size>100)throw Error('分组结果超过100组。');
  const agg={sum:'合计',mean:'均值',count:'计数',min:'最小值',max:'最大值',std:'样本标准差'}[task.aggregation];
  return checked([[...groups.map(label),'样本数',label(vcol)+' · '+agg],...Array.from(buckets.values(),({key,values})=>{
   const {n,mean,ss}=moments(values);let result;
   switch(task.aggregation){case 'sum':result=values.reduce((s,x)=>s+x,0);break;case 'mean':result=mean;break;case 'count':result=n;break;case 'min':result=Math.min(...values);break;case 'max':result=Math.max(...values);break;default:if(n<2)throw Error('标准差需要每组至少两个样本。');result=Math.sqrt(ss/(n-1))}
   return [...key,n,result];
  })]);
 }
 throw Error('未知统计任务。');
}
export function expandResearchSheets(spec){
 shape(spec,Object.hasOwn(spec||{},'analyses')?['sheets','analyses']:['sheets']);
 if(!Array.isArray(spec.sheets)||!spec.sheets.length||spec.sheets.length>6)throw Error('工作表数量无效。');
 if(!Object.hasOwn(spec,'analyses'))return spec.sheets;
 if(!Array.isArray(spec.analyses)||!spec.analyses.length||spec.analyses.length+spec.sheets.length>6)throw Error('统计输出工作表数量超限。');
 const names=new Set(spec.sheets.map(s=>typeof s?.name==='string'?s.name.toLowerCase():'')),out=[...spec.sheets];
 for(const job of spec.analyses){
  shape(job,['source','name','task']);
  if(typeof job.name!=='string'||!job.name.trim()||job.name.length>31||names.has(job.name.toLowerCase()))throw Error('统计表名称无效或重复。');
  const source=spec.sheets.find(s=>s.name===job.source);if(!source)throw Error('统计仅支持原始工作表。');
  names.add(job.name.toLowerCase());out.push({name:job.name,rows:researchRows(source.rows,job.task)});
 }
 return out;
}
