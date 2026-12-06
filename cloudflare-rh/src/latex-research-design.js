export function computeResearchDesign(task){
 if(!task||typeof task!=="object"||Array.isArray(task))throw Error("科研设计任务无效。");
 const op=task.op,need=keys=>{if(Object.keys(task).length!==keys.length+1||keys.some(k=>!Object.hasOwn(task,k)))throw Error("科研设计字段无效。")};
 const num=v=>{if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1e100)throw Error("数值须有限。");return v};
 const sum=x=>x.reduce((s,v)=>s+v,0),mean=x=>sum(x.map(v=>v/x.length)),variance=x=>{const m=mean(x);return sum(x.map(v=>(v-m)**2))/(x.length-1)};
 const arr=(v,min,max)=>{if(!Array.isArray(v)||v.length<min||v.length>max)throw Error("数据数量超限。");return v};
 const str=(s,max=500)=>{if(typeof s!=="string"||s.length>max||!s.trim())throw Error("文本字段无效。");return s.trim()};
 const rng=seed=>{if(!Number.isSafeInteger(seed)||seed<1||seed>4294967295)throw Error("种子须为非零32位整数。");let s=seed>>>0;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296}};
 const shuffle=(x,rand)=>{const a=x.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 // Approximation to normal tail using a standard rational polynomial.
 const cdf=z=>{const x=Math.abs(z),t=1/(1+.2316419*x),tail=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return z<0?tail:1-tail};
 const quantile=p=>{let a=-10,b=10;for(let i=0;i<80;i++){const m=(a+b)/2;if(cdf(m)<p)a=m;else b=m}return(a+b)/2};
 const alevel=a=>{a=num(a);if(a<.0001||a>.25)throw Error("alpha 须在0.0001至0.25。");return a};
 const out=(kind,fields,scope)=>({kind,...fields,scope,precision:"双精度计算及明确标记的统计近似。"});
 if(op==="sample_size"){
  need(["standardizedEffect","alpha","power","allocationRatio"]);const d=num(task.standardizedEffect),a=alevel(task.alpha),p=num(task.power),r=num(task.allocationRatio);
  if(d<.01||d>10||p<.5||p>.999||r<.1||r>10)throw Error("效应量、目标功效或分配比超限。");
  const z=quantile(1-a/2),zp=quantile(p),n1=Math.max(2,Math.ceil((1+1/r)*(z+zp)**2/(d*d))),n2=Math.max(2,Math.ceil(r*n1)),lambda=d/Math.sqrt(1/n1+1/n2);
  return out("approximate-sample-size",{nGroup1:n1,nGroup2:n2,total:n1+n2,standardizedEffect:d,alpha:a,targetPower:p,approximatePower:cdf(lambda-z)+cdf(-lambda-z),allocationRatio:r},"独立两样本均值、共同标准差、双侧检验的正态近似；不使用精确非中心t分布，不含脱落、聚类、重复测量或多重性调整。")
 }
 if(op==="randomized_blocks"){
  need(["blocks","groups","seed"]);const groups=arr(task.groups,2,12).map(v=>str(v,80));if(new Set(groups).size!==groups.length)throw Error("组名须唯一。");const blocks=arr(task.blocks,1,100).map(b=>arr(b,groups.length,1000).map(v=>str(v,120))),subjects=blocks.flat();if(subjects.length>2000||new Set(subjects).size!==subjects.length||blocks.some(b=>b.length%groups.length))throw Error("参与者ID须唯一，每区组人数须为组数的整数倍，总数至2000。");
  const rand=rng(task.seed),assignments=[];blocks.forEach((b,i)=>{const order=shuffle(b,rand);order.forEach((id,j)=>assignments.push({id,block:i+1,group:groups[j%groups.length]}))});
  const counts=groups.map(group=>({group,n:assignments.filter(v=>v.group===group).length}));if(counts.some(v=>v.n!==subjects.length/groups.length))throw Error("随机分配平衡复核失败。");
  return {kind:"balanced-block-randomization",n:subjects.length,seed:task.seed,counts,assignments,certificate:{withinBlockBalanceVerified:true,uniqueSubjectIDs:true},scope:"可复现的等比分区组随机分配；伪随机种子公开，不用于要求不可预测、分配隐藏或临床试验监管的正式随机化。"};
 }
 if(op==="factorial_design"){
  need(["factors","replicates","seed"]);const factors=arr(task.factors,1,8).map(v=>str(v,80)),rep=task.replicates;if(new Set(factors).size!==factors.length||!Number.isSafeInteger(rep)||rep<1||rep>20||2**factors.length*rep>1024)throw Error("因子须唯一，重复1–20，总运行至1024。");
  const treatments=Array.from({length:2**factors.length},(_,i)=>Object.fromEntries(factors.map((f,j)=>[f,i&(1<<j)?1:-1]))),rows=[];for(let r=1;r<=rep;r++)for(let i=0;i<treatments.length;i++)rows.push({replicate:r,treatment:i+1,levels:treatments[i]});
  const randomized=shuffle(rows,rng(task.seed)).map((v,i)=>({run:i+1,...v}));const n=randomized.length;if(factors.some(f=>sum(randomized.map(v=>v.levels[f]))!==0))throw Error("全因子设计平衡复核失败。");
  for(let i=0;i<factors.length;i++)for(let j=i+1;j<factors.length;j++)if(sum(randomized.map(v=>v.levels[factors[i]]*v.levels[factors[j]])))throw Error("设计列正交性复核失败。");
  return {kind:"two-level-full-factorial-design",factors,replicates:rep,n,seed:task.seed,runs:randomized,certificate:{balanceVerified:true,mainEffectColumnsOrthogonal:true},scope:"全因子两水平编码 -1/+1，全部组合等重复并随机运行顺序；不自动选择实际物理因子水平或设计安全条件。"};
 }
 if(op==="effect_size"){
  need(["groupA","groupB"]);const x=arr(task.groupA,2,10000).map(num),y=arr(task.groupB,2,10000).map(num),mx=mean(x),my=mean(y),vx=variance(x),vy=variance(y),df=x.length+y.length-2,pooled=Math.sqrt(((x.length-1)*vx+(y.length-1)*vy)/df);if(!pooled)throw Error("合并标准差为零，标准化效应量未定义。");const d=(mx-my)/pooled,J=1-3/(4*df-1);
  return out("two-group-effect-size",{n:[x.length,y.length],meanA:mx,meanB:my,difference:mx-my,pooledSD:pooled,cohensD:d,hedgesG:J*d,df},"独立组的合并样本标准差效应量；Hedges g 使用小样本近似修正，方向为A减B；不代表因果效应。")
 }
 if(op==="meta_analysis"){
  need(["studies","model","alpha"]);const studies=arr(task.studies,2,200),a=alevel(task.alpha);if(!["fixed","random-dl"].includes(task.model))throw Error("Meta模型须 fixed 或 random-dl。");
  const s=studies.map(v=>{if(!v||typeof v!=="object"||Object.keys(v).length!==3||!["name","effect","se"].every(k=>Object.hasOwn(v,k)))throw Error("研究记录须 name/effect/se。");const se=num(v.se);if(se<1e-12||se>1e12)throw Error("标准误须为正且在预算范围内。");return {name:str(v.name,200),effect:num(v.effect),se}});
  if(new Set(s.map(v=>v.name)).size!==s.length)throw Error("研究名称须唯一。");
  const w=s.map(v=>1/(v.se*v.se)),W=sum(w),fixed=sum(s.map((v,i)=>v.effect*w[i]))/W,Q=sum(s.map((v,i)=>w[i]*(v.effect-fixed)**2)),df=s.length-1,C=W-sum(w.map(v=>v*v))/W,tau2=Math.max(0,(Q-df)/C),rw=task.model==="fixed"?w:s.map(v=>1/(v.se*v.se+tau2)),total=sum(rw),estimate=sum(s.map((v,i)=>v.effect*rw[i]))/total,se=Math.sqrt(1/total),z=quantile(1-a/2),ci=[estimate-z*se,estimate+z*se],I2=Q?Math.max(0,(Q-df)/Q):0;
  return out("inverse-variance-meta-analysis",{model:task.model,k:s.length,estimate,se,ci,confidence:1-a,Q,df,tauSquared:tau2,I2,studies:s.map((v,i)=>({...v,weight:rw[i]/total,ci:[v.effect-z*v.se,v.effect+z*v.se]})),forest:s.map((v,i)=>({label:v.name,estimate:v.effect,lower:v.effect-z*v.se,upper:v.effect+z*v.se})).concat([{label:"合并效应",estimate,lower:ci[0],upper:ci[1]}])},"输入须为相同效应尺度的独立研究估计及标准误；固定逆方差或 DerSimonian–Laird 随机效应，正态近似区间；不自动评估发表偏倚、研究质量或临床结论。")
 }
 if(op==="monte_carlo"){
  need(["meanA","sdA","meanB","sdB","operation","samples","seed"]);const a=num(task.meanA),b=num(task.meanB),u=num(task.sdA),v=num(task.sdB),n=task.samples;if(u<0||v<0||!Number.isSafeInteger(n)||n<100||n>100000||!["sum","difference","product"].includes(task.operation))throw Error("Monte Carlo 参数无效。");
  const rand=rng(task.seed),normal=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand()),values=[];for(let i=0;i<n;i++){const x=a+u*normal(),y=b+v*normal();values.push(task.operation==="sum"?x+y:task.operation==="difference"?x-y:x*y)}
  values.sort((a,b)=>a-b);const m=mean(values),s=Math.sqrt(variance(values)),q=p=>{const h=(n-1)*p,j=Math.floor(h);return values[j]+(h-j)*((values[j+1]??values[j])-values[j])},lo=values[0],hi=values.at(-1),bins=40,counts=Array(bins).fill(0),width=(hi-lo)/bins;
  if(width)for(const x of values)counts[Math.min(bins-1,Math.floor((x-lo)/width))]++;else counts[0]=n;
  const theoreticalMean=task.operation==="sum"?a+b:task.operation==="difference"?a-b:a*b,theoreticalVariance=task.operation==="product"?u*u*v*v+u*u*b*b+v*v*a*a:u*u+v*v;
  return out("monte-carlo-uncertainty",{n,seed:task.seed,mean:m,sd:s,monteCarloSE:s/Math.sqrt(n),quantiles:[q(.025),q(.5),q(.975)],theoreticalMean,theoreticalSD:Math.sqrt(theoreticalVariance),points:width?counts.map((c,i)=>[lo+(i+.5)*width,c]):[[lo,n]],plotType:"bar",plotLabel:"模拟输出分布"},"独立正态输入的和、差或乘积；固定种子 Box–Muller 模拟，经验分位数非严格覆盖区间；未处理输入相关、非正态或比值。");
 }
 if(op==="bibliography_audit"){
  need(["records"]);const raw=arr(task.records,1,1000),doiGroups=new Map(),titleGroups=new Map(),records=[];
  const normalizeDOI=v=>{if(v===null||v==="")return null;if(typeof v!=="string"||v.length>500)return null;const d=v.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,"").replace(/^doi:\s*/i,"").toLowerCase();return /^10\.\d{4,9}\/[^\s<>"\\]+$/.test(d)?d:null};
  for(const [i,v] of raw.entries()){
   if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!["title","authors","year","doi"].includes(k)))throw Error("文献记录字段无效。");
   const title=typeof v.title==="string"&&v.title.length<=1000?v.title.trim():"",authors=typeof v.authors==="string"&&v.authors.length<=2000?v.authors.trim():"",year=Number.isSafeInteger(v.year)&&v.year>=1000&&v.year<=3000?v.year:null,doi=normalizeDOI(v.doi),issues=[];
   if(!title)issues.push("missing-title");if(!authors)issues.push("missing-authors");if(year===null)issues.push("invalid-or-missing-year");if(!doi)issues.push(v.doi?"invalid-doi-syntax":"missing-doi");
   const key=title.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu,"");if(doi){if(!doiGroups.has(doi))doiGroups.set(doi,[]);doiGroups.get(doi).push(i+1)}if(key&&year){const k=key+"|"+year;if(!titleGroups.has(k))titleGroups.set(k,[]);titleGroups.get(k).push(i+1)}
   records.push({id:i+1,title,authors,year,doi,issues});
  }
  const duplicates=[...doiGroups.entries()].filter(([,ids])=>ids.length>1).map(([key,ids])=>({criterion:"doi",key,ids})).concat([...titleGroups.entries()].filter(([,ids])=>ids.length>1).map(([key,ids])=>({criterion:"normalized-title-year",key,ids})));
  return {kind:"local-bibliography-audit",n:records.length,recordsWithIssues:records.filter(v=>v.issues.length).length,duplicateGroups:duplicates.length,duplicates,records,scope:"仅审计用户提供的文献元数据与 DOI 语法、疑似重复；不联网验证 DOI、作者、年份或文章存在性，不自动删除/合并文献。"};
 }
 if(op==="systematic_screening"){
  need(["records"]);const raw=arr(task.records,1,2000),seen=new Set(),counts={include:0,exclude:0,uncertain:0,pending:0},reasons=new Map(),issues=[],records=[];
  for(const [i,r] of raw.entries()){if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["id","decision","reason"].includes(k)))throw Error("筛选记录字段无效。");const id=str(r.id,200),decision=r.decision;if(!Object.hasOwn(counts,decision))throw Error("决策须 include/exclude/uncertain/pending。");const reason=typeof r.reason==="string"?r.reason.trim().slice(0,500):"";if(seen.has(id)){issues.push({row:i+1,id,issue:"duplicate-id"});continue}seen.add(id);counts[decision]++;if(decision==="exclude"){if(!reason)issues.push({row:i+1,id,issue:"missing-exclusion-reason"});else reasons.set(reason,(reasons.get(reason)??0)+1)}records.push({id,decision,reason})}
  return {kind:"systematic-screening-audit",n:records.length,counts,exclusionReasons:[...reasons.entries()].map(([reason,n])=>({reason,n})),issueCount:issues.length,issues,records,scope:"记录用户的筛选决定与排除原因，核对重复ID和缺失理由；不是自动系统综述、PRISMA合规认证或文章质量评级。"};
 }
 throw Error("未知科研设计操作。");
}
