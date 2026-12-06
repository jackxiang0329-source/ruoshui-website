import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const dist=(values,probabilities)=>({values,probabilities});
const discrete=(values,probabilities)=>calc({op:'discrete_distribution',values,probabilities}).result;
const bin=(n,p)=>calc({op:'binomial_distribution',n,p}).result;
const hyper=(population,successes,draws)=>calc({op:'hypergeometric_distribution',population,successes,draws}).result;
const sum=(left,right)=>calc({op:'independent_sum_distribution',left,right}).result;
const joint=(x,y,probabilities)=>calc({op:'joint_distribution',x,y,probabilities}).result;
const masses=r=>r.support.map(t=>t.probability);
test('离散分布合并重复取值并排序',()=>{const r=discrete(['2','-1','4/2','0'],['1/4','1/2','1/4','0']);eq(r.support,[{value:'-1',probability:'1/2',cdf:'1/2'},{value:'2',probability:'1/2',cdf:'1'}],'support');eq([r.mean,r.variance],['1/2','9/4'],'moments')});
test('二项分布及端点退化',()=>{const r=bin(3,'1/2');eq(masses(r),['1/8','3/8','3/8','1/8'],'PMF');eq([r.mean,r.variance],['3/2','3/4'],'moments');eq(bin(0,'1').support,[{value:'0',probability:'1',cdf:'1'}],'n0');eq(bin(64,'1').mean,'64','p1');eq(bin(64,'0').variance,'0','p0')});
test('超几何分布及有限总体边界',()=>{const r=hyper(5,2,2);eq(masses(r),['3/10','3/5','1/10'],'PMF');eq([r.mean,r.variance],['4/5','9/25'],'moments');eq(hyper(1,1,1).variance,'0','N1');eq(hyper(5,2,5).mean,'2','full');eq(hyper(256,120,0).mean,'0','zero draws')});
test('独立随机变量和的精确卷积',()=>{const d=dist(['0','1'],['1/2','1/2']),r=sum(d,d);eq(masses(r),['1/4','1/2','1/4'],'mass');eq([r.mean,r.variance],['1','1/2'],'moments')});
test('联合分布、条件概率与协方差',()=>{const r=joint(['0','1'],['0','1'],[['1/2','0'],['0','1/2']]);eq(r.yGivenX,[['1','0'],['0','1']],'conditional');eq(r.covariance,'1/4','cov');check(!r.independent,'dependent')});
test('独立性不等同于零协方差',()=>{const r=joint(['-1','0','1'],['0','1'],[['0','1/3'],['1/3','0'],['0','1/3']]);eq(r.covariance,'0','cov');check(!r.independent,'dependent');const q=joint(['0','1'],['0','1'],[['1/6','1/3'],['1/6','1/3']]);check(q.independent,'independent')});
test('零质量条件事件未定义',()=>{const r=joint(['0','1'],['0','1'],[['1','0'],['0','0']]);eq(r.yGivenX,[['1','0'],null],'Y|X');eq(r.xGivenY,[['1','0'],null],'X|Y');check(r.independent,'degenerate independent')});
test('非法概率拒绝，不归一化',()=>{for(const p of [['1/3','1/3'],['-1','2'],['1/0','0'],Array(2)])rejects(()=>discrete(['0','1'],p),'mass');rejects(()=>bin(65,'1/2'),'n');rejects(()=>bin(1,'2'),'p');rejects(()=>hyper(4,5,1),'K');rejects(()=>hyper(4,1,5),'draw');rejects(()=>joint(['1','2/2'],['0'],[['1/2'],['1/2']]),'duplicate');rejects(()=>joint(['1'],['0'],[['1/2']]),'mass');rejects(()=>sum({values:['1'],probabilities:['1'],extra:1},dist(['0'],['1'])),'extra');rejects(()=>calc({op:'binomial_distribution',n:2,p:'1/2',extra:1}),'extra')});
// Independent exhaustive Bernoulli and subset enumeration, integer counts.
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const equalFrac=(s,a,b,m)=>{const [u,v]=frac(s);check(u*b===a*v,m)};
function compare(r,counts,den){
 const expected=counts.map((p,k)=>({p,k})).filter(t=>t.p);
 eq(r.support.map(t=>t.value),expected.map(t=>String(t.k)),'support');
 let cumulative=0n,s1=0n,s2=0n;
 expected.forEach(({p,k},i)=>{cumulative+=p;s1+=BigInt(k)*p;s2+=BigInt(k*k)*p;equalFrac(r.support[i].probability,p,den,'mass');equalFrac(r.support[i].cdf,cumulative,den,'CDF')});
 equalFrac(r.mean,s1,den,'mean');equalFrac(r.variance,s2*den-s1*s1,den*den,'variance');
 return expected.length;
}
let binCases=0,hyperCases=0,massChecks=0;
for(let n=0;n<=9;n++)for(let u=0;u<=4;u++){
 const counts=Array(n+1).fill(0n);
 for(let mask=0;mask<(1<<n);mask++){
  let k=0,w=1n;for(let j=0;j<n;j++){const success=Boolean(mask&(1<<j));k+=Number(success);w*=BigInt(success?u:4-u)}
  counts[k]+=w;
 }
 massChecks+=compare(bin(n,u+'/4'),counts,4n**BigInt(n));binCases++;
}
for(let N=1;N<=10;N++)for(let K=0;K<=N;K++)for(let n=0;n<=N;n++){
 const counts=Array(n+1).fill(0n);let den=0n;
 for(let mask=0;mask<(1<<N);mask++){
  let count=0,k=0;for(let j=0;j<N;j++)if(mask&(1<<j)){count++;if(j<K)k++}
  if(count===n){counts[k]++;den++}
 }
 massChecks+=compare(hyper(N,K,n),counts,den);hyperCases++;
}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let jointCases=0,conditionalChecks=0,sumCases=0;
for(let i=0;i<80;i++){
 const m=1+i%4,n=1+i%5,x=Array.from({length:m},(_,j)=>j-2),y=Array.from({length:n},(_,j)=>j-3),w=x.map(()=>y.map(()=>BigInt(next()%7)));w[0][0]+=1n;
 const row=w.map(r=>r.reduce((s,v)=>s+v,0n)),col=y.map((_,j)=>w.reduce((s,r)=>s+r[j],0n)),den=row.reduce((s,v)=>s+v,0n);
 const r=joint(x.map(String),y.map(String),w.map(r=>r.map(v=>v+'/'+den)));
 let sx=0n,sy=0n,sxy=0n,ind=true;
 for(let j=0;j<m;j++)for(let k=0;k<n;k++){
  sx+=BigInt(x[j])*w[j][k];sy+=BigInt(y[k])*w[j][k];sxy+=BigInt(x[j]*y[k])*w[j][k];ind&&=w[j][k]*den===row[j]*col[k];
  if(row[j])equalFrac(r.yGivenX[j][k],w[j][k],row[j],'Y|X');else eq(r.yGivenX[j],null,'zero row');
  if(col[k])equalFrac(r.xGivenY[k][j],w[j][k],col[k],'X|Y');else eq(r.xGivenY[k],null,'zero column');
  conditionalChecks+=2;
 }
 equalFrac(r.covariance,sxy*den-sx*sy,den*den,'covariance');eq(r.independent,ind,'independence');jointCases++;
 const a=Array.from({length:m},()=>BigInt(1+next()%9)),b=Array.from({length:n},()=>BigInt(1+next()%9)),da=a.reduce((s,v)=>s+v,0n),db=b.reduce((s,v)=>s+v,0n),counts=Array(m+n-1).fill(0n);
 a.forEach((v,j)=>b.forEach((u,k)=>{counts[j+k]+=v*u}));
 const d=(v,den)=>dist(v.map((_,j)=>String(j)),v.map(p=>p+'/'+den));
 massChecks+=compare(sum(d(a,da),d(b,db)),counts,da*db);sumCases++;
}
console.log(JSON.stringify({fixed,binCases,hyperCases,jointCases,sumCases,massChecks,conditionalChecks}));

// Independent repeated Bernoulli convolution at the production size limit.
test('64次 Bernoulli 与60位概率的精确尾部',()=>{
 const n=64,den=BigInt('9'.repeat(60)),u=1n,v=den-u;
 let counts=[1n];for(let i=0;i<n;i++){const next=Array(counts.length+1).fill(0n);counts.forEach((c,k)=>{next[k]+=v*c;next[k+1]+=u*c});counts=next}
 const r=bin(n,'1/'+den);eq(compare(r,counts,den**64n),65,'all masses');
});
test('256总体64次抽样独立 Pascal 三角对照',()=>{
 const table=[[1n]];for(let i=1;i<=256;i++)table.push(Array.from({length:i+1},(_,k)=>(table[i-1][k-1]??0n)+(table[i-1][k]??0n)));
 const N=256,K=137,n=64,counts=Array.from({length:n+1},(_,k)=>table[K][k]*table[N-K][n-k]);
 eq(compare(hyper(N,K,n),counts,table[N][n]),65,'large support');
});
test('分数支持集与不同分母的独立和',()=>{
 const r=sum(dist(['-1/2','2/3'],['1/3','2/3']),dist(['1/2','-2/3'],['1/4','3/4']));
 eq(r.support.map(t=>t.value),['-7/6','0','7/6'],'sorted rational support');
 eq(masses(r),['1/4','7/12','1/6'],'merged mass');
 eq(r.mean,'-7/72','mean');
});
test('256项支持上限及超额拒绝',()=>{
 const d=(n,step)=>dist(Array.from({length:n},(_,i)=>String(i*step)),Array(n).fill('1/'+n));
 const r=sum(d(16,1),d(16,16));eq(r.support.length,256,'support limit');eq(r.mean,'255/2','mean');
 rejects(()=>sum(d(17,1),d(16,17)),'overflow');
});
test('16乘16独立联合分布及条件归一性',()=>{
 const x=Array.from({length:16},(_,i)=>String(i)),p=x.map(()=>x.map(()=>'1/256')),r=joint(x,x,p);
 check(r.independent&&r.covariance==='0','independent');eq(r.yGivenX[15],Array(16).fill('1/16'),'conditionals');eq(r.xMarginal.mean,'15/2','mean');
});
import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const d=dist(['0','1'],['1/2','1/2']);
const tasks=[
 {tool:'exact',task:{op:'discrete_distribution',...d}},
 {tool:'exact',task:{op:'binomial_distribution',n:3,p:'1/2'}},
 {tool:'exact',task:{op:'hypergeometric_distribution',population:5,successes:2,draws:2}},
 {tool:'exact',task:{op:'independent_sum_distribution',left:d,right:d}},
 {tool:'exact',task:{op:'joint_distribution',x:['0','1'],y:['0','1'],probabilities:[['1/2','0'],['0','1/2']]}}
];
test('五类概率任务授权及用户不计算意图',()=>{
 for(const {task} of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');rejects(()=>parseUnifiedPlan(raw,{}),'disabled');
  check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:task.op}}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 for(const prompt of ['求条件概率','计算二项分布','联合概率分布','covariance','hypergeometric','random variable'])check(needsMathTools(prompt),'intent '+prompt);
 check(!needsMathTools('不要计算，只排版概率分布'),'opt out');
});
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'计算二项分布、条件概率与独立和',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('joint_distribution'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===5,'dispatch');
eq(report.records.map(r=>r.result.mean??r.result.covariance),['1/2','3/2','4/5','1','1/4'],'results');
const bad=await runUnifiedMath({config:{},prompt:'求概率分布',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,probabilities:['1/4','1/4']}},tasks[1]]})});
check(bad.records[0].status==='failed'&&!Object.hasOwn(bad.records[0],'result'),'invalid probability');
eq(bad.records[1].result.mean,'3/2','subsequent');
console.log(JSON.stringify({totalFixed:fixed,largeBinomialSupport:65,largeHypergeometricSupport:65,dispatch:'passed',failureIsolation:'passed'}));
