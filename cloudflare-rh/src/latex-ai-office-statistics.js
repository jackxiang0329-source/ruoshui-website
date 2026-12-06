// Bounded deterministic scientific statistics and multi-factor grouped summaries.
// No model-supplied formula evaluation, external data, or silent removal of missing observations.
function shape(v,keys){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error('统计任务字段无效。')}
const numeric=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
function column(value,width){if(!Number.isSafeInteger(value)||value<1||value>width)throw Error('统计列号无效。');return value-1}
function sample(values,min=1){if(values.length<min||values.length>199||values.some(v=>!numeric(v)))throw Error('统计要求完整有限数值样本，不自动删除缺失值。');return values}
// Neumaier summation and a split mean avoid rounding away small deviations
// around a large baseline. Retain centered vectors for all covariance/OLS work.
function sum(values){
 let total=0,correction=0;
 for(const x of values){const next=total+x;correction+=Math.abs(total)>=Math.abs(x)?(total-next)+x:(x-next)+total;total=next}
 return total+correction;
}
function moments(v,requireVariance=true){
 const n=v.length,origin=sum(v)/n,shifted=v.map(x=>x-origin);
 // Correct the rounded mean only when each subtraction is exact by Sterbenz's lemma
 // (or one operand is zero). With mixed signs the correction can invent a false mean.
 const exactShift=v.every(x=>x===0||origin===0||(Math.sign(x)===Math.sign(origin)&&Math.abs(x)>=Math.abs(origin)/2&&Math.abs(x)/2<=Math.abs(origin)));
 const offset=exactShift?sum(shifted)/n:0;
 const centered=shifted.map(x=>x-offset),ss=sum(centered.map(x=>x*x));
 // Nonconstant samples must not silently become zero or severely rounded variance.
 // Keep the current bounded binary64 contract; ask for rescaling instead of fabricating precision.
 if(requireVariance&&v.some(x=>x!==v[0])&&ss/Math.max(1,n-1)<2**-1022)throw Error('样本方差低于正常浮点表示范围，请调整数据单位后重试。');
 return {n,mean:origin+offset,origin,offset,centered,ss};
}
// Shared cached Excel formula/pivot calculation; reference parsing stays in the caller.
// Keep the original finite-result contract and empty-range semantics.
export function officeNumericAggregate(kind,values){
 if(!Array.isArray(values)||values.length>3980)throw Error('Excel 数值范围无效。');
 for(const v of values)if(typeof v!=='number'||!Number.isFinite(v))throw Error('Excel 数值范围无效。');
 const n=values.length;let result;
 switch(kind){
  case 'SUM':result=sum(values);break;
  case 'COUNT':result=n;break;
  case 'AVERAGE':result=sum(values)/n;break;
  case 'MIN':result=n?Math.min(...values):0;break;
  case 'MAX':result=n?Math.max(...values):0;break;
  case 'PRODUCT':result=n?values.reduce((a,b)=>a*b,1):0;break;
  case 'MEDIAN':{
   const sorted=[...values].sort((a,b)=>a-b);
   const a=sorted[(n-1)>>1],b=sorted[n>>1],s=a+b;
   result=Number.isFinite(s)?s/2:a/2+b/2;break;
  }
  case 'VAR':case 'STDEV':{
   if(n<2)throw Error('样本统计至少需要两个数值。');
   const variance=moments(values).ss/(n-1);
   result=kind==='VAR'?variance:Math.sqrt(variance);break;
  }
  default:throw Error('不支持的 Excel 公式。');
 }
 if(!Number.isFinite(result))throw Error('公式结果不可计算或超出范围。');
 return result;
}
function quantile(sorted,p){const h=(sorted.length-1)*p,i=Math.floor(h);return sorted[i]+(sorted[Math.min(i+1,sorted.length-1)]-sorted[i])*(h-i)}
function checked(rows){if(rows.length>200||rows.some(r=>r.some(v=>typeof v==='number'&&(!Number.isFinite(v)||Math.abs(v)>1e12))))throw Error('统计结果超出工作簿数值或行数范围。');return rows}
// Centered, column-normalized QR with two-pass modified Gram-Schmidt.
// Reject ill-conditioned designs; do not use normal equations to solve coefficients.
function multipleRegression(data,task,width,label){
 shape(task,['kind','predictors','y']);
 if(!Array.isArray(task.predictors)||task.predictors.length<2||task.predictors.length>5||new Set(task.predictors).size!==task.predictors.length)throw Error('多元回归需要2–5个不同自变量。');
 const cols=task.predictors.map(i=>column(i,width)),yc=column(task.y,width),p=cols.length,n=data.length;
 if(cols.includes(yc)||n<p+2)throw Error('多元回归自由度不足或变量重复。');
 const y=sample(data.map(r=>r[yc]),p+2),my=moments(y),centerY=my.centered;
 if(my.ss===0)throw Error('因变量为常量，无法计算决定系数。');
 const dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
 const means=[],scales=[],xs=cols.map(c=>{
  const raw=sample(data.map(r=>r[c]),p+2),m=moments(raw),norm=Math.sqrt(m.ss);
  if(!(norm>0))throw Error('存在常量自变量。');
  means.push(m.mean);scales.push(norm);return m.centered.map(v=>v/norm);
 });
 const q=[],r=Array.from({length:p},()=>Array(p).fill(0));
 for(let j=0;j<p;j++){
  const v=[...xs[j]];
  for(let pass=0;pass<2;pass++)for(let i=0;i<j;i++){
   const proj=dot(q[i],v);r[i][j]+=proj;for(let k=0;k<n;k++)v[k]-=proj*q[i][k];
  }
  const norm=Math.sqrt(dot(v,v));
  if(!(norm>=1e-8))throw Error('回归设计矩阵秩不足或近共线。');
  r[j][j]=norm;q.push(v.map(x=>x/norm));
 }
 // Infinity-norm condition estimate of the small triangular factor.
 function solve(b){
  const out=Array(p).fill(0);
  for(let i=p-1;i>=0;i--){let v=b[i];for(let j=i+1;j<p;j++)v-=r[i][j]*out[j];out[i]=v/r[i][i]}
  return out;
 }
 const inverse=Array.from({length:p},(_,j)=>solve(Array.from({length:p},(_,i)=>i===j?1:0)));
 const normR=Math.max(...r.map(row=>row.reduce((s,x)=>s+Math.abs(x),0)));
 const normInv=Math.max(...Array.from({length:p},(_,i)=>inverse.reduce((s,col)=>s+Math.abs(col[i]),0)));
 const condition=normR*normInv;
 if(!Number.isFinite(condition)||condition>1e8)throw Error('回归设计矩阵数值条件过差。');
 const projected=q.map(v=>dot(v,centerY)),normalized=solve(projected),coeff=normalized.map((v,i)=>v/scales[i]);
 const intercept=my.mean-dot(coeff,means),residual=centerY.map((v,i)=>v-xs.reduce((s,col,j)=>s+col[i]*normalized[j],0));
 const sse=dot(residual,residual),df=n-p-1,ratio=sse/my.ss;
 // Compute explained variation directly in the orthonormal basis, avoiding 1-SSE/SST cancellation.
 const explained=sum(projected.map(v=>(v/Math.sqrt(my.ss))**2));
 const r2=Math.min(1,explained);
 // Independently check normal-equation residuals of the solved least-squares system.
 if(xs.some(col=>Math.abs(dot(col,residual))>1e-7*Math.sqrt(my.ss))||ratio>1+1e-8||Math.abs(explained+ratio-1)>1e-7)throw Error('回归残差一致性检查失败。');
 return checked([['指标','结果'],['因变量',label(yc)],['样本数',n],['自变量数',p],['截距',intercept],...cols.map((col,i)=>['系数 · '+label(col),coeff[i]]),['决定系数 R²',r2],['调整 R²',(r2*(n-1)-p)/df],['残差平方和',sse],['残差自由度',df],['残差标准误',Math.sqrt(sse/df)],['归一化设计条件估计',condition],['范围','含截距多元 OLS；不提供显著性或因果结论']]);
}
function oneWayAnova(data,task,width,label){
 shape(task,['kind','group','value']);const g=column(task.group,width),v=column(task.value,width);
 if(g===v)throw Error('分组和度量列必须不同。');
 const groups=new Map();
 for(const row of data){
  const k=row[g],x=row[v];if(typeof k!=='string'||!k.trim()||k.length>100||!numeric(x))throw Error('方差分析需要完整文本组别及数值样本。');
  if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);
 }
 const n=data.length,k=groups.size;if(k<2||k>20||[...groups.values()].some(v=>v.length<2))throw Error('方差分析需要2–20组，每组至少两个样本。');
 const all=moments(data.map(r=>r[v])),ms=[...groups.values()].map(values=>moments(values));
 const within=ms.reduce((s,m)=>s+m.ss,0),between=ms.reduce((s,m)=>s+m.n*((m.origin-all.origin)+(m.offset-all.offset))**2,0),total=all.ss;
 if(!(within>0)||!(total>0)||Math.abs(total-within-between)>1e-8*total)throw Error('组内方差为零或平方和分解未通过核验。');
 const df1=k-1,df2=n-k,F=(between/df1)/(within/df2);
 return checked([['指标','结果'],['组别',label(g)],['度量',label(v)],['样本数',n],['组数',k],['组间平方和',between],['组内平方和',within],['总平方和',total],['组间自由度',df1],['组内自由度',df2],['组间均方',between/df1],['组内均方',within/df2],['F 统计量',F],['效应量 η²',between/total],['范围','单因素方差分析；未检验独立性、正态性、方差齐性，不提供 p 值或显著性结论']]);
}
export function researchRows(rows,task){
 if(!Array.isArray(rows)||rows.length<2||rows.length>200||!Array.isArray(rows[0]))throw Error('统计源数据范围无效。');
 const width=rows[0].length;
 if(!width||width>20||rows.some(r=>!Array.isArray(r)||r.length!==width))throw Error('统计源列数不一致。');
 const data=rows.slice(1),label=c=>{const v=rows[0][c];if(typeof v!=='string'||!v.trim()||v.length>100)throw Error('统计源列名无效。');return v};
 if(task?.kind==='multiple-regression')return multipleRegression(data,task,width,label);
 if(task?.kind==='anova-one-way')return oneWayAnova(data,task,width,label);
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
  const xy=sum(mx.centered.map((v,i)=>v*my.centered[i])),r=Math.max(-1,Math.min(1,(xy/Math.sqrt(mx.ss))/Math.sqrt(my.ss))),slope=xy/mx.ss,intercept=(my.origin-slope*mx.origin)+(my.offset-slope*mx.offset);
  const head=[['指标','结果'],['自变量',label(a)],['因变量',label(b)],['配对样本数',x.length],['Pearson r',r],['样本协方差',xy/(x.length-1)]];
  if(task.kind==='correlation')return checked(head);
  const sse=sum(mx.centered.map((v,i)=>(my.centered[i]-slope*v)**2));
  return checked([...head,['OLS 斜率',slope],['截距',intercept],['决定系数 R²',sse===0?1:r*r],['残差平方和',sse],['残差标准误',Math.sqrt(sse/(x.length-2))],['范围','含截距单变量线性回归；未检验模型假设，不提供因果或显著性结论']]);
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
   const {n,mean,ss}=moments(values,task.aggregation==='std');let result;
   switch(task.aggregation){case 'sum':result=sum(values);break;case 'mean':result=mean;break;case 'count':result=n;break;case 'min':result=Math.min(...values);break;case 'max':result=Math.max(...values);break;default:if(n<2)throw Error('标准差需要每组至少两个样本。');result=Math.sqrt(ss/(n-1))}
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
