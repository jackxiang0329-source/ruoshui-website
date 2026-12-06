(function(root){
 'use strict';
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const numeric=s=>{
  const t=s.trim();if(!t)return {kind:'missing'};
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t))return {kind:'invalid'};
  const v=Number(t);return Number.isFinite(v)&&Math.abs(v)<=1e30?{kind:'number',value:v===0?0:v}:{kind:'invalid'};
 };
 const quantile=(a,p)=>{const h=(a.length-1)*p,i=Math.floor(h),f=h-i;return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*f};
 function inspect(headers,rows,config){
  need(Array.isArray(headers)&&headers.length>=1&&headers.length<=64&&headers.every(h=>typeof h==='string'&&h.trim())&&new Set(headers).size===headers.length,'列名无效');
  need(Array.isArray(rows)&&rows.length>=1&&rows.length<=10000&&rows.length*headers.length<=65536,'表格超过预算');
  need(rows.every(r=>Array.isArray(r)&&r.length===headers.length&&r.every(v=>typeof v==='string')),'表格行宽或类型无效');
  need(config&&typeof config==='object'&&!Array.isArray(config)&&Object.keys(config).sort().join(',')==='columns,duplicates,missing,scale','处理配置无效');
  const {columns,missing,duplicates,scale}=config;
  need(Array.isArray(columns)&&columns.length>=1&&columns.length<=64&&new Set(columns).size===columns.length&&columns.every(c=>headers.includes(c)),'请选择唯一且存在的列名');
  need(['reject','drop','median'].includes(missing)&&['keep','drop'].includes(duplicates)&&['none','zscore'].includes(scale),'未知处理方式');
  const indices=columns.map(c=>headers.indexOf(c)),seen=new Set(),entries=[],duplicateRows=[];
  for(const [i,r] of rows.entries()){
   const key=JSON.stringify(r),duplicate=seen.has(key);seen.add(key);if(duplicate)duplicateRows.push(i+1);
   if(duplicate&&duplicates==='drop')continue;
   entries.push({row:i+1,cells:indices.map(k=>numeric(r[k]))});
  }
  const profiles=columns.map((name,j)=>{
   const cells=entries.map(e=>e.cells[j]),values=cells.filter(c=>c.kind==='number').map(c=>c.value).sort((a,b)=>a-b);
   const n=values.length,missingCount=cells.filter(c=>c.kind==='missing').length,invalidCount=cells.filter(c=>c.kind==='invalid').length;
   const median=n?quantile(values,.5):null,q1=n?quantile(values,.25):null,q3=n?quantile(values,.75):null;
   const iqr=n?q3-q1:null,lower=n?q1-1.5*iqr:null,upper=n?q3+1.5*iqr:null;
   return {name,n,missing:missingCount,invalid:invalidCount,median,q1,q3,outlierRows:n?entries.filter(e=>e.cells[j].kind==='number'&&(e.cells[j].value<lower||e.cells[j].value>upper)).map(e=>e.row):[]};
  });
  const issues=[];
  if(profiles.some(p=>p.invalid))issues.push('选中列含非数值或超限文本；不会自动转换');
  if(missing==='reject'&&profiles.some(p=>p.missing))issues.push('选中列存在空值，请显式选择处理方式');
  if(missing==='median'&&profiles.some(p=>p.n===0))issues.push('没有有效数值的列无法中位数填补');
  const kept=entries.filter(e=>missing!=='drop'||!e.cells.some(c=>c.kind==='missing'));
  if(kept.length===0)issues.push('处理后没有数据行');
  if(kept.length>4096)issues.push('输出超过4096行，请先分片或筛选');
  const output={schema:'rhmath-data-qc/1',status:'blocked',sourceRows:rows.length,columns:[...columns],config:{columns:[...columns],missing,duplicates,scale},duplicateRows,profiles,issues,retainedRows:[],droppedRows:[],imputed:[],scaling:[],data:null,scope:'列统计基于重复处理后、缺失处理前的数据；四分位线性插值，IQR离群仅标记；不自动删除离群值，不推断缺失机制。行号从首个数据记录1开始，不是文件物理行号。'};
  if(issues.length)return output;
  const matrix=kept.map(e=>e.cells.map((c,j)=>{if(c.kind==='number')return c.value;output.imputed.push({row:e.row,column:columns[j]});return profiles[j].median}));
  if(scale==='zscore'){
   const stats=columns.map((name,j)=>{
    const a=matrix.map(r=>r[j]),mean=a.reduce((s,x)=>s+x,0)/a.length;
    const sd=a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/(a.length-1)):0;
    return {name,mean,sd};
   });
   if(stats.some(s=>!(s.sd>0)||!Number.isFinite(s.sd))){issues.push('样本不足或常量列无法进行样本标准差标准化');return output}
   output.scaling=stats;for(const r of matrix)for(let j=0;j<r.length;j++)r[j]=(r[j]-stats[j].mean)/stats[j].sd;
  }
  need(matrix.every(r=>r.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e30)),'转换结果超限');
  const ids=new Set(kept.map(e=>e.row));output.retainedRows=kept.map(e=>e.row);output.droppedRows=rows.map((_,i)=>i+1).filter(i=>!ids.has(i));output.data=matrix;output.status='ready';return output;
 }
 const api=Object.freeze({inspect});if(typeof module==='object'&&module.exports)module.exports=api;else Object.defineProperty(root,'RHMathDataQC',{value:api,writable:false,configurable:false});
})(globalThis);
