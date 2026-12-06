import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const piece=(lower,upper,bernstein)=>({lower,upper,bernstein});
const query={lower:'0',upper:'1/2',quantile:'1/2',steps:12};
const density=(pieces,q={})=>calc({op:'piecewise_density',pieces,...query,...q}).result;
const beta=(alpha,b,q={})=>calc({op:'beta_integer_distribution',alpha,beta:b,...query,...q}).result;
const bt=(n,successes,p,alternative='two-sided',alpha='1/20')=>calc({op:'exact_binomial_test',n,successes,p,alternative,alpha}).result;
test('均匀密度精确矩及分位数包围',()=>{const r=density([piece('0','1',['1'])]);eq([r.mean,r.variance,r.interval.probability],['1/2','1/12','1/2'],'uniform');eq(r.quantile.upper,'1/2','median');eq(r.quantile.width,'1/4096','width')});
test('三角密度和整数 Beta 一致',()=>{const r=density([piece('0','1',['0','2'])]),b=beta(2,1);eq([r.mean,r.variance,r.interval.probability],['2/3','1/18','1/4'],'triangular');eq(r.quantile,b.quantile,'beta')});
test('分段不连续密度、空隙与左分位数',()=>{const r=density([piece('2','3',['1/2']),piece('0','1',['1/2'])],{lower:'1',upper:'2'});eq(r.interval.probability,'0','gap');eq(r.mean,'3/2','mean');check(r.quantile.upper==='1'||Number(r.quantile.upper.split('/')[0])/Number(r.quantile.upper.split('/')[1])<1.001,'left quantile');eq(density([piece('0','1',['1/2']),piece('2','3',['1/2'])],{quantile:'1'}).quantile.upper,'3','endpoint')});
test('负支持与局部坐标',()=>{const r=density([piece('-2','0',['1/2'])],{lower:'-3',upper:'-1',quantile:'0'});eq([r.mean,r.variance,r.interval.probability,r.quantile.lower],['-1','1/3','1/2','-2'],'negative support')});
test('Beta(2,2) 及对称性',()=>{const r=beta(2,2);eq([r.mean,r.variance,r.interval.probability],['1/2','1/20','1/2'],'beta22')});
test('精确二项双侧和单尾',()=>{eq(bt(5,5,'1/2').pValue,'1/16','two');eq(bt(5,5,'1/2','greater').pValue,'1/32','greater');eq(bt(5,5,'1/2','less').pValue,'1','less');check(bt(5,5,'1/2','greater').rejectNull,'reject');check(!bt(5,5,'1/2').rejectNull,'not reject')});
test('非对称双侧质量排序及退化零假设',()=>{const r=bt(3,2,'1/4');eq(r.includedOutcomes,[2,3],'mass order');eq(r.pValue,'5/32','p');eq(bt(3,1,'0').pValue,'0','impossible');eq(bt(3,0,'0').pValue,'1','certain')});
test('非法密度与检验参数拒绝',()=>{for(const p of [[],Array(1),[piece('0','1',['-1','3'])],[piece('0','1',['1/2'])],[piece('1','0',['1'])],[piece('0','2',['1/4']),piece('1','2',['1/2'])]])rejects(()=>density(p),'density');rejects(()=>density([piece('0','1',['1'])],{lower:'1',upper:'0'}),'interval');rejects(()=>beta(7,8),'degree');rejects(()=>beta(0,1),'shape');rejects(()=>bt(0,0,'1/2'),'n');rejects(()=>bt(4,5,'1/2'),'success');rejects(()=>bt(4,2,'1/2','other'),'alternative');rejects(()=>bt(4,2,'1/2','less','1'),'alpha');rejects(()=>density([piece('0','1',['1'])],{steps:33}),'steps')});
// Independent integer combinatorics: beta CDF equals binomial survival with
// n=alpha+beta-1, evaluated using exact integer weights, not density integrals.
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const same=([a,b],[c,d])=>a*d===b*c;
const choose=(n,k)=>{let v=1n;for(let j=1;j<=k;j++)v=v*BigInt(n-j+1)/BigInt(j);return v};
function betaCDF(a,b,x){const [u,v]=x,n=a+b-1;let total=0n;for(let k=a;k<=n;k++)total+=choose(n,k)*u**BigInt(k)*(v-u)**BigInt(n-k);return norm(total,v**BigInt(n))}
let betaCases=0,cdfChecks=0,bracketChecks=0;
for(let a=1;a<=13;a++)for(let b=1;b<=14-a;b++){
 for(let k=1;k<=3;k++){
  const q=String(k)+'/4',r=beta(a,b,{lower:'0',upper:q,quantile:q,steps:16});
  check(same(frac(r.interval.probability),betaCDF(a,b,frac(q))),'independent CDF');cdfChecks++;
  const lo=betaCDF(a,b,frac(r.quantile.lower)),hi=betaCDF(a,b,frac(r.quantile.upper)),[u,v]=frac(q);
  check(lo[0]*v<=u*lo[1]&&hi[0]*v>=u*hi[1],'independent quantile bracket');
  check(same(frac(r.quantile.width),[1n,65536n]),'bracket width');bracketChecks++;
  betaCases++;
 }
}
// Independent enumeration of Bernoulli strings, then compare exact p-values.
let testCases=0;
for(let n=1;n<=8;n++)for(let u=0;u<=4;u++){
 const counts=Array(n+1).fill(0n);
 for(let mask=0;mask<(1<<n);mask++){let k=0,w=1n;for(let j=0;j<n;j++){const bit=!!(mask&(1<<j));k+=Number(bit);w*=BigInt(bit?u:4-u)}counts[k]+=w}
 for(let k=0;k<=n;k++)for(const alternative of ['less','greater','two-sided']){
  const selected=counts.map((v,j)=>({v,j})).filter(({v,j})=>alternative==='less'?j<=k:alternative==='greater'?j>=k:v<=counts[k]);
  const expected=norm(selected.reduce((s,t)=>s+t.v,0n),4n**BigInt(n)),r=bt(n,k,u+'/4',alternative);
  check(same(frac(r.pValue),expected),'p-value');eq(r.includedOutcomes,selected.map(t=>t.j),'outcomes');eq(r.rejectNull,20n*expected[0]<=expected[1],'decision');testCases++;
 }
}
console.log(JSON.stringify({fixed,betaCases,cdfChecks,bracketChecks,testCases}));

// Independent mixture of transformed integer Beta densities. Moment and
// interval oracle uses the finite binomial-tail identity rather than
// polynomial conversion or antiderivatives.
const add=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),neg=([a,b])=>[-a,b],div=([a,b],[c,d])=>norm(a*d,b*c);
const wire=([a,b])=>b===1n?String(a):a+'/'+b;
const cmp=([a,b],[c,d])=>a*d<c*b?-1:a*d>c*b?1:0;
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let mixtureCases=0,mixtureMassChecks=0,mixtureCDFChecks=0,mixtureMomentChecks=0,mixtureBracketChecks=0;
for(let i=0;i<96;i++){
 const count=1+i%8,parts=[];let lower=-5n,total=0n;
 for(let j=0;j<count;j++){
  const d=next()%7,width=BigInt(1+next()%4),w=Array.from({length:d+1},()=>BigInt(next()%7));w[j%(d+1)]+=1n;
  const mass=w.reduce((s,v)=>s+v,0n);
  parts.push({lo:lower,hi:lower+width,width,w,d,mass});total+=mass;lower+=width+BigInt(next()%3);
 }
 const pieces=parts.map(p=>piece(String(p.lo),String(p.hi),p.w.map(v=>wire(norm(v*BigInt(p.d+1),total*p.width)))));
 const lo=[BigInt(next()%17-8),2n],hi=add(lo,[BigInt(next()%13),3n]),target=norm(BigInt(1+next()%19),20n),steps=20;
 const r=density(pieces,{lower:wire(norm(...lo)),upper:wire(hi),quantile:wire(target),steps});
 const cdf=x=>{
  let totalCDF=[0n,1n];
  for(const p of parts){
   if(cmp(x,[p.lo,1n])<=0)continue;
   if(cmp(x,[p.hi,1n])>=0){totalCDF=add(totalCDF,norm(p.mass,total));continue}
   const u=div(add(x,[-p.lo,1n]),[p.width,1n]);
   p.w.forEach((w,j)=>{totalCDF=add(totalCDF,mul(norm(w,total),betaCDF(j+1,p.d-j+1,u)))});
  }
  return totalCDF;
 };
 let m1=[0n,1n],m2=[0n,1n];
 parts.forEach((p,j)=>{
  eq(r.pieces[j].mass,wire(norm(p.mass,total)),'piece mass');mixtureMassChecks++;
  p.w.forEach((w,k)=>{
   const a=BigInt(k+1),b=BigInt(p.d+2),e1=norm(a,b),e2=norm(a*(a+1n),b*(b+1n)),weight=norm(w,total);
   m1=add(m1,mul(weight,add([p.lo,1n],mul([p.width,1n],e1))));
   m2=add(m2,mul(weight,add(add([p.lo*p.lo,1n],mul([2n*p.lo*p.width,1n],e1)),mul([p.width*p.width,1n],e2))));
  });
 });
 for(const [key,value] of [['mean',m1],['secondMoment',m2],['variance',add(m2,neg(mul(m1,m1)))]]){check(same(frac(r[key]),value),'mixture '+key);mixtureMomentChecks++}
 for(const [key,value] of [['cdfLower',cdf(lo)],['cdfUpper',cdf(hi)],['probability',add(cdf(hi),neg(cdf(lo)))]]){check(same(frac(r.interval[key]),value),'mixture '+key);mixtureCDFChecks++}
 const l=frac(r.quantile.lower),h=frac(r.quantile.upper);
 check(cmp(cdf(l),target)<0&&cmp(cdf(h),target)>=0,'generalized inverse bracket');
 check(same(frac(r.quantile.width),norm(parts.at(-1).hi-parts[0].lo,2n**BigInt(steps))),'width');
 mixtureBracketChecks++;mixtureCases++;
}
test('最高12次 Bernstein 密度和32次二分',()=>{
 const r=beta(13,1,{lower:'0',upper:'1/2',quantile:'1/2',steps:32});
 eq(r.interval.probability,'1/8192','CDF');eq(r.quantile.width,'1/4294967296','width');
 check(cmp(betaCDF(13,1,frac(r.quantile.lower)),[1n,2n])<0&&cmp(betaCDF(13,1,frac(r.quantile.upper)),[1n,2n])>=0,'bracket');
});
test('零密度段省略，支持端点定义正确',()=>{
 const pieces=[piece('-5','-3',['0']),piece('0','1',['1']),piece('3','5',['0','0'])];
 const r=density(pieces,{quantile:'0'});eq(r.pieces.length,1,'positive only');eq(r.quantile.lower,'0','support start');
 eq(density(pieces,{quantile:'1'}).quantile.upper,'1','support end');
});
test('64次精确二项检验与独立整数卷积',()=>{
 const n=64,u=17n,v=53n;let counts=[1n];
 for(let j=0;j<n;j++){const next=Array(counts.length+1).fill(0n);counts.forEach((w,k)=>{next[k]+=(v-u)*w;next[k+1]+=u*w});counts=next}
 for(const k of [0,1,16,32,63,64])for(const alt of ['less','greater','two-sided']){
  const r=bt(n,k,'17/53',alt),selected=counts.map((w,j)=>({w,j})).filter(({w,j})=>alt==='less'?j<=k:alt==='greater'?j>=k:w<=counts[k]);
  check(same(frac(r.pValue),norm(selected.reduce((s,t)=>s+t.w,0n),v**64n)),'large p-value');
 }
});
console.log(JSON.stringify({mixtureCases,mixtureMassChecks,mixtureCDFChecks,mixtureMomentChecks,mixtureBracketChecks}));
import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const tasks=[
 {tool:'exact',task:{op:'piecewise_density',pieces:[piece('0','1',['1'])],...query}},
 {tool:'exact',task:{op:'beta_integer_distribution',alpha:2,beta:2,...query}},
 {tool:'exact',task:{op:'exact_binomial_test',n:5,successes:5,p:'1/2',alternative:'greater',alpha:'1/20'}}
];
test('连续概率和统计检验任务授权及不计算意图',()=>{
 for(const {task} of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:task.op}}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 for(const prompt of ['求概率密度','计算分位数','二项检验','beta distribution','hypothesis test'])check(needsMathTools(prompt),'intent');
 check(!needsMathTools('不要计算，只排版概率密度'),'opt out');
});
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'计算连续概率密度、Beta 分布和二项检验',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('exact_binomial_test'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===3,'dispatch');
eq(report.records[0].result.interval.probability,'1/2','interval');
eq(report.records[1].result.variance,'1/20','beta');
eq(report.records[2].result.pValue,'1/32','test');
const failed=await runUnifiedMath({config:{},prompt:'计算连续概率',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,pieces:[piece('0','1',['1/2'])]}},tasks[2]]})});
check(failed.records[0].status==='failed'&&!Object.hasOwn(failed.records[0],'result'),'invalid density');
eq(failed.records[1].result.pValue,'1/32','subsequent');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',failureIsolation:'passed'}));
