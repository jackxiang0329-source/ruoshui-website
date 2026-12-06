export function computeResearchApplied(t){
 const req=k=>{if(!t||Object.keys(t).length!==k.length+1||k.some(x=>!Object.hasOwn(t,x)))throw Error("参数字段不匹配。")},num=v=>{if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1e50)throw Error("数值超限。");return v},vec=(v,l=1,h=10000)=>{if(!Array.isArray(v)||v.length<l||v.length>h)throw Error("数组长度超限。");return v.map(num)},sum=a=>a.reduce((s,v)=>s+v,0),mean=a=>sum(a)/a.length,dot=(a,b)=>sum(a.map((v,i)=>v*b[i])),out=(kind,v,scope)=>({kind,...v,scope,precision:"IEEE-754 双精度近似。"}),plot=(points,plotLabel,plotType="line")=>({points,plotLabel,plotType});
 const matrix=(v,limit=256)=>{if(!Array.isArray(v)||v.length<1||v.length>limit||!Array.isArray(v[0])||v[0].length<1||v[0].length>limit)throw Error("矩阵大小超限。");return v.map(r=>vec(r,v[0].length,v[0].length))};
 switch(t.op){
 case "ndvi_raster":{
 req(["red","nearInfrared"]);const a=matrix(t.red),b=matrix(t.nearInfrared);if(a.length!==b.length||a[0].length!==b[0].length||a.concat(b).some(r=>r.some(v=>v<0)))throw Error("波段须同尺寸非负反射率。");const grid=a.map((r,i)=>r.map((v,j)=>v+b[i][j]===0?null:(b[i][j]-v)/(b[i][j]+v))),x=grid.flat().filter(v=>v!==null);if(!x.length)throw Error("无有效像元。");return out("ndvi-raster",{grid,validPixels:x.length,invalidPixels:a.length*a[0].length-x.length,mean:mean(x),min:Math.min(...x),max:Math.max(...x)},"逐像元 (NIR−Red)/(NIR+Red)；零分母为空；输入须已经配准、校正，不含遥感影像文件解码或云掩膜。")
 }
 case "moran_spatial_autocorrelation":{
 req(["values","weights"]);const x=vec(t.values,3,100),W=matrix(t.weights,100),n=x.length;if(W.length!==n||W[0].length!==n||W.some((r,i)=>r[i]!==0||r.some((v,j)=>v<0||v!==W[j][i])))throw Error("空间权重须同维、非负对称、对角零。");const z=x.map(v=>v-mean(x)),s0=sum(W.flat()),den=dot(z,z);if(!s0||!den)throw Error("权重总和或数据方差为零。");const I=n/s0*sum(W.map((r,i)=>z[i]*dot(r,z)))/den;return out("global-moran-i",{n,moranI:I,randomizationExpectation:-1/(n-1),weightSum:s0},"全局 Moran I 描述统计，采用给定对称权重；无显著性或空间因果推断。")
 }
 case "gini_lorenz":{
 req(["values"]);const x=vec(t.values,2).sort((a,b)=>a-b),n=x.length,total=sum(x);if(x.some(v=>v<0)||!total)throw Error("要求非负值且总和正。");let acc=0;const points=[[0,0]];for(let i=0;i<n;i++){acc+=x[i];points.push([(i+1)/n,acc/total])}const G=2*sum(x.map((v,i)=>(i+1)*v))/(n*total)-(n+1)/n;return out("gini-lorenz",{n,gini:Math.max(0,Math.min(1,G)),...plot(points,"Lorenz 曲线")},"等权非负样本 Gini，未做有限样本偏差校正、抽样权重或置信区间。")
 }
 case "difference_in_differences":{
 req(["treatedBefore","treatedAfter","controlBefore","controlAfter"]);const a=vec(t.treatedBefore,2),b=vec(t.treatedAfter,2),c=vec(t.controlBefore,2),d=vec(t.controlAfter,2),means=[a,b,c,d].map(mean);return out("two-period-did",{estimate:(means[1]-means[0])-(means[3]-means[2]),means,treatedChange:means[1]-means[0],controlChange:means[3]-means[2],...plot([[0,means[0]],[1,means[1]]],"处理组均值变化")},"两组两期均值双重差分点估计；因果解释须平行趋势、无干扰等假设；不含聚类标准误或事件研究。")
 }
 case "cohen_kappa":{
 req(["ratingsA","ratingsB"]);const a=t.ratingsA,b=t.ratingsB;if(!Array.isArray(a)||!Array.isArray(b)||a.length<2||a.length>10000||a.length!==b.length||a.concat(b).some(v=>typeof v!=="string"||!v.trim()||v.length>100))throw Error("要求同长度非空类别标签。");const classes=[...new Set(a.concat(b))].sort();if(classes.length>64)throw Error("类别超过64。");const idx=new Map(classes.map((v,i)=>[v,i])),n=a.length,M=classes.map(()=>classes.map(()=>0));a.forEach((v,i)=>M[idx.get(v)][idx.get(b[i])]++);const po=sum(M.map((r,i)=>r[i]))/n,pe=sum(M.map((r,i)=>sum(r)*sum(M.map(row=>row[i]))))/(n*n);return out("cohen-unweighted-kappa",{n,classes,confusionMatrix:M,observedAgreement:po,expectedAgreement:pe,kappa:pe===1?null:(po-pe)/(1-pe)},"Cohen 无权 κ，类别名严格匹配；κ 未定义返回 null；不含置信区间。")
 }
 case "cohort_risk_comparison":{
 req(["exposedEvents","exposedTotal","controlEvents","controlTotal"]);const [a,n,c,m]=[t.exposedEvents,t.exposedTotal,t.controlEvents,t.controlTotal];if([a,n,c,m].some(v=>!Number.isSafeInteger(v)||v<0||v>1e9)||n===0||m===0||a>n||c>m)throw Error("事件数/总数无效。");const p=a/n,q=c/m,rr=q?p/q:null,or=a>0&&c>0&&n>a&&m>c?a*(m-c)/(c*(n-a)):null,z=1.959963984540054;const rrCI=a>0&&c>0&&n>a&&m>c?[Math.exp(Math.log(rr)-z*Math.sqrt(1/a-1/n+1/c-1/m)),Math.exp(Math.log(rr)+z*Math.sqrt(1/a-1/n+1/c-1/m))]:null;return out("cohort-risk-comparison",{exposedRisk:p,controlRisk:q,riskDifference:p-q,riskRatio:rr,oddsRatio:or,riskRatioCI95:rrCI},"独立二组队列的未调整风险、风险差及风险比；正单元格时给出对数Wald近似95%区间；不能据此作个体诊疗或因果结论。")
 }
 case "stress_strain_modulus":{
 req(["strain","stress","elasticPoints"]);const x=vec(t.strain,3),y=vec(t.stress,x.length,x.length),n=t.elasticPoints;if(!Number.isSafeInteger(n)||n<3||n>x.length||x.some((v,i)=>i&&v<=x[i-1]))throw Error("应变须严格递增，弹性拟合点数无效。");const a=x.slice(0,n),b=y.slice(0,n),mx=mean(a),my=mean(b),u=a.map(v=>v-mx),v=b.map(w=>w-my),E=dot(u,v)/dot(u,u),intercept=my-E*mx;if(E<=0)throw Error("所选区间不支持正弹性模量。");const sse=sum(b.map((v,i)=>(v-intercept-E*a[i])**2)),sst=dot(v,v);return out("stress-strain-elastic-fit",{elasticModulus:E,intercept,rSquared:sst?1-sse/sst:null,elasticPoints:n,...plot(x.map((v,i)=>[v,y[i]]),"应力–应变","scatter")},"用户指定前 n 个弹性区点做线性拟合，应变无量纲，模量单位与应力相同；不自动确定屈服点或材料合格性。")
 }
 case "weibull_reliability":{
 req(["shape","scale","times"]);const k=num(t.shape),s=num(t.scale),x=vec(t.times,1,2000);if(k<=0||s<=0||x.some((v,i)=>v<0||(i&&v<=x[i-1])))throw Error("形状/尺度正，时间非负严格递增。");const p=x.map(v=>Math.exp(-Math.pow(v/s,k)));return out("weibull-reliability",{medianLifetime:s*Math.pow(Math.LN2,1/k),...plot(x.map((v,i)=>[v,p[i]]),"Weibull 可靠度"),survival:p},"给定二参数 Weibull 分布的可靠度；不从删失数据拟合参数，不提供寿命认证。")
 }
 case "time_weighted_mean":{
 req(["times","values"]);const x=vec(t.times,2),y=vec(t.values,x.length,x.length);if(x.some((v,i)=>i&&v<=x[i-1]))throw Error("时间须严格递增。");const integral=sum(x.slice(1).map((v,i)=>(v-x[i])*(y[i]+y[i+1])/2));return out("time-weighted-mean",{duration:x.at(-1)-x[0],integral,mean:integral/(x.at(-1)-x[0]),...plot(x.map((v,i)=>[v,y[i]]),"观测时间序列")},"不规则采样按梯形积分计算时间加权均值；假设采样间线性变化，未处理暴露阈值或法规。")
 }
 case "raster_image_metrics":{
 req(["reference","candidate","peak"]);const a=matrix(t.reference),b=matrix(t.candidate),peak=num(t.peak);if(peak<=0||a.length!==b.length||a[0].length!==b[0].length||a.concat(b).some(r=>r.some(v=>v<0||v>peak)))throw Error("灰度矩阵须同尺寸且在[0,peak]。");const x=a.flat(),y=b.flat(),mse=mean(x.map((v,i)=>(v-y[i])**2)),mx=mean(x),my=mean(y),u=x.map(v=>v-mx),v=y.map(w=>w-my),c1=(.01*peak)**2,c2=(.03*peak)**2,ssim=(2*mx*my+c1)*(2*mean(u.map((x,i)=>x*v[i]))+c2)/((mx*mx+my*my+c1)*(mean(u.map(x=>x*x))+mean(v.map(x=>x*x))+c2));return out("grayscale-matrix-quality",{mse,rmse:Math.sqrt(mse),psnr:mse===0?null:10*Math.log10(peak*peak/mse),identical:mse===0,globalSSIM:ssim},"灰度数值矩阵 MSE、PSNR 与全局 SSIM（非滑窗标准SSIM）；相同矩阵PSNR无穷用 null 表示；不处理临床影像文件或诊断。")
 }
 case "rna_cpm_normalization":{
 req(["geneIds","counts"]);const g=t.geneIds,M=matrix(t.counts);if(!Array.isArray(g)||g.length!==M.length||g.some(v=>typeof v!=="string"||!v.trim()||v.length>100)||new Set(g).size!==g.length||M.some(r=>r.some(v=>!Number.isSafeInteger(v)||v<0)))throw Error("基因ID唯一，计数为非负整数。");const totals=M[0].map((_,j)=>sum(M.map(r=>r[j])));if(totals.some(v=>!v))throw Error("样本总计数为零。");return out("rna-counts-per-million",{geneIds:g,librarySizes:totals,cpm:M.map(r=>r.map((v,j)=>v/totals[j]*1e6))},"按样本库大小 CPM 归一化；不是 TPM/DESeq2，也不进行差异表达显著性分析。")
 }
 case "life_cycle_inventory":{
 req(["activities","emissionFactors"]);const a=vec(t.activities),f=vec(t.emissionFactors,a.length,a.length);if(a.concat(f).some(v=>v<0))throw Error("本工具仅处理非负活动量与排放因子。");const components=a.map((v,i)=>v*f[i]);return out("life-cycle-inventory-sum",{total:sum(components),components,...plot(components.map((v,i)=>[i+1,v]),"分项环境负荷","bar")},"活动量×排放因子求和，用户须保证一致单位、边界及功能单位；不自动提供数据库或完整生命周期评价。")
 }
 default:throw Error("未知应用科研任务。");
 }
}
