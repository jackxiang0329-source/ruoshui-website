export function computeResearchExtended(task,parseCSV){
 if(!task||typeof task!=="object"||Array.isArray(task))throw Error("无效科研任务。");
 const op=task.op,need=keys=>{if(Object.keys(task).some(k=>!["op",...keys].includes(k))||keys.some(k=>!Object.hasOwn(task,k)))throw Error("科研任务参数不匹配。")};
 const num=v=>{if(typeof v==="string"&&/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(v.trim()))v=Number(v);if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1e100)throw Error("无效数值。");return v};
 const sum=a=>a.reduce((s,v)=>s+v,0),mean=a=>sum(a.map(v=>v/a.length)),dot=(a,b)=>sum(a.map((v,i)=>v*b[i])),sd=a=>{const m=mean(a);return Math.sqrt(sum(a.map(v=>(v-m)**2))/(a.length-1))},distance=(a,b)=>sum(a.map((v,i)=>(v-b[i])**2));
 const data=()=>parseCSV(task.csv,task.delimiter),indices=(d,names)=>{if(!Array.isArray(names)||!names.length||names.length>32||new Set(names).size!==names.length)throw Error("列名无效。");return names.map(n=>{const i=d.headers.indexOf(n);if(i<0)throw Error("列不存在："+n);return i})};
 const select=(names,min=2)=>{const d=data(),ix=indices(d,names),rows=[];let omitted=0;for(const r of d.rows){const a=ix.map(i=>r[i].trim());if(a.some(v=>v==="")){omitted++;continue}rows.push(a.map(num))}if(rows.length<min)throw Error("完整数据不足。");return {rows,omitted}};
 const out=(kind,value,scope)=>({kind,...value,scope,precision:"IEEE-754 双精度数值近似；非严格误差证书。"});
 if(op==="data_clean"){
  need(["csv","delimiter","columns","dropMissing","dropDuplicates"]);if(typeof task.dropMissing!=="boolean"||typeof task.dropDuplicates!=="boolean")throw Error("清洗选项须为布尔值。");
  const d=data(),ix=indices(d,task.columns),rows=[],seen=new Set(),missingByColumn=ix.map(()=>0);let missingRemoved=0,duplicatesRemoved=0;
  for(const row of d.rows){const r=ix.map(i=>row[i].trim());r.forEach((v,i)=>{if(v==="")missingByColumn[i]++});if(task.dropMissing&&r.some(v=>v==="")){missingRemoved++;continue}const key=JSON.stringify(r);if(task.dropDuplicates&&seen.has(key)){duplicatesRemoved++;continue}seen.add(key);rows.push(r)}
  const quote=s=>/[",;\t\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
  return {kind:"cleaned-research-data",headers:task.columns,totalRows:d.rows.length,remainingRows:rows.length,missingRemoved,duplicatesRemoved,missingByColumn,rows,csv:[task.columns,...rows].map(r=>r.map(quote).join(",")).join("\n"),scope:"选择列、首尾空白清理及显式缺失/重复行删除；不进行插补或异常值自动删除。CSV 为原始文本数据，导入电子表格时应将不可信文本按文本处理。"};
 }
 if(op==="exploratory_plot"){
  need(["csv","delimiter","columns","method","bins"]);if(!["scatter","histogram"].includes(task.method))throw Error("绘图方法无效。");
  if(task.method==="scatter"){if(task.columns.length!==2)throw Error("散点图须两列。");const {rows,omitted}=select(task.columns);return out("research-scatter",{n:rows.length,omitted,columns:task.columns,points:rows.slice(0,1000),plotLabel:task.columns.join(" – "),plotType:"scatter"},"完整观测行；图表最多展示前1000点。")}
  if(task.columns.length!==1||!Number.isSafeInteger(task.bins)||task.bins<2||task.bins>100)throw Error("直方图须一列及2–100箱。");
  const {rows,omitted}=select(task.columns,1),v=rows.map(r=>r[0]),lo=Math.min(...v),hi=Math.max(...v);if(lo===hi)return out("research-histogram",{n:v.length,omitted,intervals:[[lo,hi,v.length]],points:[[lo,v.length]],plotType:"bar",plotLabel:"频数"},"常量数据用单箱展示。");
  const width=(hi-lo)/task.bins,counts=Array(task.bins).fill(0);for(const x of v)counts[Math.min(task.bins-1,Math.floor((x-lo)/width))]++;return out("research-histogram",{n:v.length,omitted,intervals:counts.map((c,i)=>[lo+i*width,i===counts.length-1?hi:lo+(i+1)*width,c]),points:counts.map((c,i)=>[lo+(i+.5)*width,c]),plotType:"bar",plotLabel:"频数"},"等宽直方图；最后一个箱含右端点，其余右端点不包含。")
 }
 if(op==="multiple_testing"){
  need(["pValues","method","alpha"]);const a=num(task.alpha);if(a<=0||a>=1||!["bh","holm","bonferroni"].includes(task.method)||!Array.isArray(task.pValues)||task.pValues.length<1||task.pValues.length>10000)throw Error("多重检验参数无效。");
  const p=task.pValues.map(num);if(p.some(v=>v<0||v>1))throw Error("p 值须在[0,1]。");const n=p.length,o=p.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v),adj=Array(n);
  if(task.method==="bh"){let next=1;for(let i=n-1;i>=0;i--){next=Math.min(next,o[i].v*n/(i+1));adj[o[i].i]=next}}
  else if(task.method==="holm"){let prev=0;for(let i=0;i<n;i++){prev=Math.max(prev,Math.min(1,o[i].v*(n-i)));adj[o[i].i]=prev}}else for(let i=0;i<n;i++)adj[i]=Math.min(1,p[i]*n);
  return out("multiple-testing-adjustment",{method:task.method,alpha:a,tests:p.map((v,i)=>({pValue:v,adjustedP:adj[i],reject:adj[i]<=a})),rejections:adj.filter(v=>v<=a).length},"BH 控制 FDR 依赖独立或适当正相关等条件；Holm/Bonferroni 控制族错误率。输入 p 值须来自有效检验。");
 }
 if(op==="kmeans"){
  need(["csv","delimiter","columns","clusters","standardize","maxIterations"]);const {rows,omitted}=select(task.columns,3),n=rows.length,p=task.columns.length,k=task.clusters,max=task.maxIterations;if(typeof task.standardize!=="boolean"||!Number.isSafeInteger(k)||k<2||k>12||k>=n||!Number.isSafeInteger(max)||max<1||max>200||p>12||n*k*p*max>50000000)throw Error("聚类参数或计算预算超限。");
  const cols=Array.from({length:p},(_,j)=>rows.map(r=>r[j])),means=cols.map(mean),scales=cols.map(c=>task.standardize?sd(c):1);if(scales.some(v=>!v))throw Error("标准化不允许常量列。");const z=rows.map(r=>r.map((v,j)=>(v-means[j])/scales[j])),centers=[z[0].slice()];
  while(centers.length<k){let i=-1,best=0;for(let j=0;j<n;j++){const d=Math.min(...centers.map(c=>distance(z[j],c)));if(d>best){i=j;best=d}}if(i<0)throw Error("不同观测点不足以初始化聚类。");centers.push(z[i].slice())}
  let labels=Array(n).fill(-1),converged=false,iterations=0;
  for(;iterations<max;iterations++){const next=z.map(r=>{let j=0;for(let i=1;i<k;i++)if(distance(r,centers[i])<distance(r,centers[j]))j=i;return j}),groups=Array.from({length:k},()=>[]);next.forEach((c,i)=>groups[c].push(z[i]));if(groups.some(g=>!g.length))throw Error("出现空簇，当前初始化未能完成聚类。");for(let j=0;j<k;j++)centers[j]=Array.from({length:p},(_,l)=>mean(groups[j].map(r=>r[l])));converged=next.every((v,i)=>v===labels[i]);labels=next;if(converged){iterations++;break}}
  return out(converged?"kmeans-clustering":"unresolved",{algorithm:"Lloyd k-means",n,omitted,columns:task.columns,clusters:k,iterations,converged,centers:centers.map(c=>c.map((v,j)=>v*scales[j]+means[j])),labels,sizes:Array.from({length:k},(_,i)=>labels.filter(v=>v===i).length),withinClusterSS:sum(z.map((v,i)=>distance(v,centers[labels[i]]))),points:rows.slice(0,1000).map((r,i)=>[r[0],p>1?r[1]:0]),pointGroups:labels.slice(0,1000),plotLabel:"聚类 · 前两列",plotType:"scatter"},"确定性最远点初始化；标准化时簇内平方和位于标准化空间。仅局部优化，不能保证全局最优。");
 }
 if(op==="logistic_regression"){
  need(["csv","delimiter","response","predictors","maxIterations"]);const {rows,omitted}=select([task.response,...task.predictors],5),n=rows.length,p=task.predictors.length+1,max=task.maxIterations;
  if(p<2||p>9||n<=p||!Number.isSafeInteger(max)||max<1||max>100||n*p*p*max>50000000)throw Error("逻辑回归维度或预算超限。");
  const y=rows.map(r=>r[0]);if(y.some(v=>v!==0&&v!==1)||y.every(v=>v===y[0]))throw Error("响应必须含0及1两类。");
  const cols=task.predictors.map((_,j)=>rows.map(r=>r[j+1])),means=cols.map(mean),scales=cols.map(sd);if(scales.some(v=>!v))throw Error("预测变量存在常量列。");
  const X=rows.map(r=>[1,...r.slice(1).map((v,j)=>(v-means[j])/scales[j])]),sigmoid=z=>z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z)),loss=b=>sum(X.map((r,i)=>{const z=dot(r,b);return Math.max(z,0)+Math.log1p(Math.exp(-Math.abs(z)))-y[i]*z}));
  const solve=(A,b)=>{const R=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<p;i++){let k=i;for(let j=i+1;j<p;j++)if(Math.abs(R[j][i])>Math.abs(R[k][i]))k=j;if(Math.abs(R[k][i])<1e-10)return null;[R[i],R[k]]=[R[k],R[i]];const d=R[i][i];for(let j=i;j<=p;j++)R[i][j]/=d;for(let j=0;j<p;j++)if(j!==i){const d=R[j][i];for(let l=i;l<=p;l++)R[j][l]-=d*R[i][l]}}return R.map(r=>r[p])};
  let b=Array(p).fill(0),converged=false,iter=0,gradientNorm=null;
  for(;iter<max;iter++){const prob=X.map(r=>sigmoid(dot(r,b))),g=Array.from({length:p},(_,j)=>sum(X.map((r,i)=>r[j]*(y[i]-prob[i])))),H=Array.from({length:p},(_,j)=>Array.from({length:p},(_,k)=>sum(X.map((r,i)=>r[j]*r[k]*prob[i]*(1-prob[i])))));gradientNorm=Math.max(...g.map(Math.abs));const step=solve(H,g);if(!step||Math.max(...b.map(Math.abs))>25)break;if(gradientNorm<1e-8&&Math.max(...step.map(Math.abs))<1e-7){converged=true;break}const old=loss(b);let factor=1,accepted=false;for(let j=0;j<25;j++,factor/=2){const q=b.map((v,i)=>v+factor*step[i]);if(loss(q)<=old){b=q;accepted=true;break}}if(!accepted)break}
  if(!converged)return {kind:"unresolved",iterations:iter,gradientNorm,scope:"无惩罚逻辑回归未收敛；可能存在完全/准完全分离或共线性，不输出有限MLE结论。"};
  const slopes=b.slice(1).map((v,j)=>v/scales[j]),intercept=b[0]-dot(slopes,means),probabilities=X.map(r=>sigmoid(dot(r,b))),logLikelihood=-loss(b),yMean=mean(y),nullLL=sum(y.map(v=>v*Math.log(yMean)+(1-v)*Math.log1p(-yMean)));
  return out("binary-logistic-regression",{n,omitted,iterations:iter,coefficients:[{name:"intercept",estimate:intercept},...task.predictors.map((name,i)=>({name,estimate:slopes[i],oddsRatio:Math.exp(slopes[i])}))],logLikelihood,mcfaddenR2:1-logLikelihood/nullLL,trainingAccuracy:mean(probabilities.map((v,i)=>Number((v>=.5?1:0)===y[i]))),gradientNorm,probabilities:probabilities.slice(0,1000)},"无惩罚二元 Logistic MLE，阻尼 Newton；训练准确率不是泛化性能；不提供未核验的推断 p 值。")
 }
 if(op==="kaplan_meier"){
  need(["csv","delimiter","time","event"]);const {rows,omitted}=select([task.time,task.event]),n=rows.length;if(rows.some(([t,e])=>t<0||e!==0&&e!==1))throw Error("时间非负且事件编码0删失/1事件。");
  const groups=new Map();for(const [t,e] of rows){if(!groups.has(t))groups.set(t,[0,0]);groups.get(t)[e===1?0:1]++}
  let risk=n,survival=1,greenwood=0,median=null,table=[],points=[[0,1]];
  for(const [time,[events,censored]] of [...groups.entries()].sort((a,b)=>a[0]-b[0])){points.push([time,survival]);if(events){survival*=1-events/risk;if(risk>events)greenwood+=events/(risk*(risk-events));if(median===null&&survival<=.5)median=time}points.push([time,survival]);table.push({time,atRisk:risk,events,censored,survival,se:survival===0?0:survival*Math.sqrt(greenwood)});risk-=events+censored}
  return out("kaplan-meier",{n,omitted,medianSurvival:median,table,points:points.length<=1000?points:undefined,plotType:"line",plotLabel:"Kaplan–Meier 生存函数"},"同一时间先处理事件再删失；Greenwood 标准误；要求独立观测与非信息性删失；不提供临床判断或组间检验。")
 }
 if(op==="signal_spectrum"){
  need(["csv","delimiter","column","sampleRate","removeMean"]);const {rows,omitted}=select([task.column]),x=rows.map(r=>r[0]),n=x.length,rate=num(task.sampleRate);if(omitted||n<4||n>2048||rate<=0||typeof task.removeMean!=="boolean")throw Error("频谱须4–2048个无缺失等间隔样本，采样率为正。");
  const m=task.removeMean?mean(x):0,v=x.map(t=>t-m),points=[];for(let k=0;k<=Math.floor(n/2);k++){let re=0,im=0;for(let j=0;j<n;j++){const a=2*Math.PI*k*j/n;re+=v[j]*Math.cos(a);im-=v[j]*Math.sin(a)}points.push([k*rate/n,Math.hypot(re,im)/n*(k===0||n%2===0&&k===n/2?1:2)])}
  const peak=points.slice(1).reduce((a,b)=>a[1]>=b[1]?a:b);return out("single-sided-amplitude-spectrum",{n,sampleRate:rate,frequencyResolution:rate/n,peakFrequency:peak[0],peakAmplitude:peak[1],points,plotType:"line",plotLabel:"单边振幅谱 (Hz)"},"矩形窗 DFT 单边振幅谱；无插值、无抗混叠校正或窗函数修正；泄漏与混叠须结合采样条件分析。")
 }
 if(op==="experimental_integral"){
  need(["csv","delimiter","x","y"]);const {rows,omitted}=select([task.x,task.y]),n=rows.length;if(omitted||rows.some((v,i)=>i&&v[0]<=rows[i-1][0]))throw Error("实验积分要求无缺失，x 严格递增。");let integral=0;const cumulative=[[rows[0][0],0]];for(let i=1;i<n;i++){integral+=(rows[i][0]-rows[i-1][0])*(rows[i][1]+rows[i-1][1])/2;cumulative.push([rows[i][0],integral])}return out("experimental-trapezoid-integral",{n,integral,points:cumulative.slice(0,1000),plotType:"line",plotLabel:"累计梯形积分"},"非均匀网格复合梯形公式；精确于分片线性插值，不提供真实未知曲线的截断误差界。")
 }
 if(op==="solution_dilution"){
  need(["stockConcentration","targetConcentration","finalVolume"]);const s=num(task.stockConcentration),t=num(task.targetConcentration),v=num(task.finalVolume);if(s<=0||t<0||t>s||v<=0)throw Error("要求储备浓度>0，目标浓度在0至储备浓度之间，最终体积>0。");const stock=t*v/s;return out("solution-dilution",{stockVolume:stock,diluentVolume:v-stock,finalVolume:v,dilutionFactor:t?s/t:null},"C₁V₁=C₂V₂；浓度须使用相同单位，输出体积与输入体积同单位；假设体积可加且无反应，不是具体危险化学实验操作指南。")
 }
 if(op==="sequence_alignment"){
  need(["sequenceA","sequenceB","match","mismatch","gap"]);const readSeq=s=>{if(typeof s!=="string"||s.length>2000)throw Error("序列长度超限。");s=s.replace(/\s/g,"").toUpperCase();if(!s.length||!/^[ACGTN]+$/.test(s))throw Error("仅支持 A/C/G/T/N DNA 字符。");return s};
  const a=readSeq(task.sequenceA),b=readSeq(task.sequenceB),m=a.length,n=b.length,match=num(task.match),mismatch=num(task.mismatch),gap=num(task.gap);
  if(m*n>250000||![match,mismatch,gap].every(Number.isSafeInteger)||match<1||match>100||mismatch>0||mismatch< -100||gap>=0||gap< -100)throw Error("比对预算或整数评分无效。");
  const cols=n+1,D=new Int32Array((m+1)*cols),T=new Uint8Array(D.length),at=(i,j)=>i*cols+j;for(let i=1;i<=m;i++){D[at(i,0)]=i*gap;T[at(i,0)]=1}for(let j=1;j<=n;j++){D[at(0,j)]=j*gap;T[at(0,j)]=2}
  const score=(a,b)=>a===b&&a!=="N"?match:mismatch;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){const d=D[at(i-1,j-1)]+score(a[i-1],b[j-1]),u=D[at(i-1,j)]+gap,l=D[at(i,j-1)]+gap;D[at(i,j)]=Math.max(d,u,l);T[at(i,j)]=d>=u&&d>=l?0:u>=l?1:2}
  let i=m,j=n,A=[],B=[];while(i||j){const t=T[at(i,j)];if(t===0){A.push(a[--i]);B.push(b[--j])}else if(t===1){A.push(a[--i]);B.push("-")}else{A.push("-");B.push(b[--j])}}
  A.reverse();B.reverse();let recovered=0,identical=0;for(let k=0;k<A.length;k++){recovered+=A[k]==="-"||B[k]==="-"?gap:score(A[k],B[k]);if(A[k]===B[k]&&A[k]!=="N")identical++}if(recovered!==D[at(m,n)]||A.join("").replaceAll("-","")!==a||B.join("").replaceAll("-","")!==b)throw Error("比对回溯复核失败。");
  return {kind:"exact-global-sequence-alignment",score:recovered,alignedA:A.join(""),alignedB:B.join(""),alignedLength:A.length,identity:identical/A.length,certificate:{dynamicProgrammingOptimalScoreVerified:true,tracebackScoreVerified:true},scope:"Needleman–Wunsch 全局 DNA 序列比对；线性缺口罚分，N 不计为确定匹配；同分时固定回溯规则。不用于临床诊断或功能预测。"};
 }
 throw Error("未知扩展科研操作。");
}
