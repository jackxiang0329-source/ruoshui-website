// Bounded exact statistical inference; no external dependencies.
export function exactInference(task){
 const gcd=(a,b)=>{while(b)[a,b]=[b,a%b];return a<0n?-a:a};
 const fraction=(n,d)=>{if(d<=0n)throw Error('分母必须为正。');const g=gcd(n,d);n/=g;d/=g;return d===1n?String(n):`${n}/${d}`};
 const integer=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('整数参数超出范围。');return v};
 const alphaRead=v=>{if(typeof v!=='string'||!/^\d{1,60}(?:\/\d{1,60})?$/.test(v))throw Error('显著性水平须为有理数字符串。');const [a,b='1']=v.split('/').map(BigInt);const n=a,d=typeof b==='bigint'?b:BigInt(b);if(n<=0n||n>=d)throw Error('显著性水平须严格介于0和1。');return [n,d]};
 const choose=(n,k)=>{if(k<0||k>n)return 0n;let r=1n;for(let j=1;j<=Math.min(k,n-k);j++)r=r*BigInt(n-j+1)/BigInt(j);return r};
 const [an,ad]=alphaRead(task.alpha);
 if(task.op==='fisher_exact_test'){
  const t=task.table;if(!Array.isArray(t)||t.length!==2||Array.from(t).some(r=>!Array.isArray(r)||r.length!==2))throw Error('列联表须为2×2。');
  const [a,b,c,d]=Array.from(t,r=>Array.from(r,v=>integer(v,0,256))).flat(),N=integer(a+b+c+d,1,256),R=a+b,C=a+c;
  if(!['less','greater','two-sided'].includes(task.alternative))throw Error('备择假设无效。');
  const den=choose(N,R),lo=Math.max(0,R+C-N),hi=Math.min(R,C),rows=[];
  for(let x=lo;x<=hi;x++)rows.push([x,choose(C,x)*choose(N-C,R-x)]);
  if(rows.reduce((s,r)=>s+r[1],0n)!==den)throw Error('超几何质量复核失败。');
  const observed=rows[a-lo][1],selected=rows.filter(([x,w])=>task.alternative==='less'?x<=a:task.alternative==='greater'?x>=a:w<=observed),num=selected.reduce((s,r)=>s+r[1],0n);
  const crossA=BigInt(a*d),crossB=BigInt(b*c);
  return {kind:'exact-fisher-test',table:[[a,b],[c,d]],alternative:task.alternative,alpha:fraction(an,ad),pValue:fraction(num,den),observedMass:fraction(observed,den),includedTopLeftCounts:selected.map(r=>r[0]),rejectNull:num*ad<=den*an,sampleOddsRatio:crossB?fraction(crossA,crossB):null,oddsRatioStatus:crossB?'finite':crossA?'infinite':'undefined',certificate:{unitMassVerified:true},scope:'固定行列边际、零假设优势比为1；双侧按概率质量排序（含相等项）。样本交叉乘积比不是条件最大似然估计；不验证抽样设计。'};
 }
 if(task.op!=='binomial_confidence_interval')throw Error('不支持的统计推断。');
 const n=integer(task.n,1,64),k=integer(task.successes,0,n),steps=integer(task.steps,1,32),D=2n**BigInt(steps);
 const coeff=Array.from({length:n+1},(_,j)=>choose(n,j)),den=D**BigInt(n);
 const compare=(x,side)=>{
  let num=0n;for(let j=0;j<=n;j++)if(side==='lower'?j>=k:j<=k)num+=coeff[j]*x**BigInt(j)*(D-x)**BigInt(n-j);
  const delta=2n*ad*num-an*den;return delta<0n?-1:delta>0n?1:0;
 };
 const bracket=(side,edge)=>{
  if(edge!==null)return {lo:edge,hi:edge,endpoint:true};
  let lo=0n,hi=D;
  for(let i=0;i<steps;i++){const m=(lo+hi)/2n,s=compare(m,side);if(!s){lo=hi=m;break}if(side==='lower'?s<0:s>0)lo=m;else hi=m}
  const l=compare(lo,side),h=compare(hi,side);if(side==='lower'?(l>0||h<0):(l<0||h>0))throw Error('置信端点包围复核失败。');
  return {lo,hi,endpoint:false};
 };
 const L=bracket('lower',k===0?0n:null),U=bracket('upper',k===n?D:null);
 if(L.lo>U.hi||L.hi-L.lo>1n||U.hi-U.lo>1n)throw Error('置信区间证书无效。');
 const show=b=>({lower:fraction(b.lo,D),upper:fraction(b.hi,D),width:fraction(b.hi-b.lo,D),exact:b.lo===b.hi,boundary:b.endpoint});
 return {kind:'exact-binomial-confidence-bracket',n,successes:k,alpha:fraction(an,ad),confidence:fraction(ad-an,ad),estimate:fraction(BigInt(k),BigInt(n)),interval:{lower:fraction(L.lo,D),upper:fraction(U.hi,D)},lowerEndpoint:show(L),upperEndpoint:show(U),certificate:{tailBracketsVerified:true,outwardRounding:true},scope:'独立同分布 Bernoulli 的双侧等尾 Clopper–Pearson 区间；真实端点由有理区间包围，外扩区间覆盖率至少为名义水平，不将近似端点称为精确根。'};
}
