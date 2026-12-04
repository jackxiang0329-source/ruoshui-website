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
