import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const hit=(matrix,targets)=>calc({op:'markov_hitting',matrix,targets}).result;
const ch=(matrix,targets)=>calc({op:'ctmc_hitting',matrix,targets}).result;
const cs=matrix=>calc({op:'ctmc_stationary',matrix}).result;
const ct=(matrix,initial,time,order)=>calc({op:'ctmc_transition',matrix,initial,time,order}).result;
const P=[['1/2','1/4','1/4'],['0','1','0'],['0','0','1']],Q=[['-2','1','1'],['0','0','0'],['0','0','0']];
test('失败概率非零时条件与无条件期望不同',()=>{const r=hit(P,[2]);eq(r.hittingProbabilities,['1/2','1','0'],'h');eq(r.expectedTime,['infinity','0','infinity'],'time');eq(r.conditionalExpectedTime,['2','0',null],'conditional');eq(r.weightedFiniteTime,['1','0','0'],'weighted')});
test('多目标集合与时刻零命中',()=>{const r=hit(P,[3,2]);eq(r.targets,[2,3],'sorted');eq(r.hittingProbabilities,['1','1','1'],'all');eq(r.expectedTime,['2','0','0'],'mean');eq(hit(P,[1,2,3]).expectedTime,['0','0','0'],'all targets')});
test('目标位于不可约周期链内',()=>{const r=hit([['0','1','0'],['0','0','1'],['1','0','0']],[2]);eq(r.expectedTime,['1','0','2'],'cycle')});
test('连续时间竞争退出与条件时间',()=>{const r=ch(Q,[2]);eq(r.hittingProbabilities,['1/2','1','0'],'probability');eq(r.conditionalExpectedTime,['1/2','0',null],'time');eq(r.weightedFiniteTime,['1/4','0','0'],'weighted')});
test('连续时间平稳分布及零生成矩阵',()=>{const r=cs([['-2','2'],['3','-3']]);eq(r.stationaryExtremes[0].distribution,['3/5','2/5'],'pi');check(r.unique&&r.convergesForEveryInitial&&!Object.hasOwn(r.classes[0],'period'),'CTMC');eq(cs([['0','0'],['0','0']]).stationaryExtremes.length,2,'zero');eq(ch([['0','0'],['0','0']],[1]).expectedTime,['0','infinity'],'unreachable')});
test('均匀化截断指数因子与严格尾界',()=>{const r=ct([['-1','1'],['0','0']],['1','0'],'1',2);eq(r.exponentialFactorExponent,'-1','exp');eq(r.scaledDistribution,['1','3/2'],'coefficients');eq(r.scaledMass,'5/2','mass');eq(r.errorBound,'2/9','bound')});
test('零时间、零速率与大时间保守界',()=>{const r=ct(Q,['1','0','0'],'0',0);eq(r.errorBound,'0','zero');eq(r.scaledDistribution,['1','0','0'],'identity');eq(ct([['0']],['1'],'100',32).errorBound,'0','zero rate');eq(ct(Q,['1','0','0'],'100',2).errorBound,'1','trivial')});
test('不合法生成矩阵、目标、概率及时间拒绝',()=>{for(const q of [[['1','-1'],['0','0']],[['-1','2'],['0','0']],[['-1']],Array(2)])rejects(()=>cs(q),'Q');for(const t of [[],[0],[4],[2,2],Array(1),['2']])rejects(()=>hit(P,t),'target');rejects(()=>ct(Q,['1','0','0'],'-1',3),'negative time');rejects(()=>ct(Q,['1/2','0','0'],'1',3),'mass');rejects(()=>ct(Q,['1','0','0'],'1',33),'order');rejects(()=>calc({op:'markov_hitting',matrix:P,targets:[2],extra:1}),'extra')});
// Independent rational backward recurrence for forward-only chains with self loops,
// arbitrary target sets and competing exits. No linear solver in the oracle.
function norm(a,b){if(b<0n){a=-a;b=-b}let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const add=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),div=([a,b],[c,d])=>norm(a*d,b*c),same=([a,b],[c,d])=>a*d===b*c;
const wire=([a,b])=>b===1n?String(a):a+'/'+b;
const z=()=>[0n,1n];
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let cases=0,hittingChecks=0,conditionalChecks=0,ctmcChecks=0,uniformizationChecks=0;
for(let i=0;i<96;i++){
 const n=2+i%7,ids=Array.from({length:n},(_,j)=>j),W=ids.map(j=>{
  const r=Array(n).fill(0n);for(let k=0;k<8;k++)r[j+next()%(n-j)]++;return r;
 }),targets=ids.filter(j=>(i+j*3)%5===0);if(!targets.length)targets.push(n-1);
 const matrix=W.map(r=>r.map(v=>v+'/8')),rate=BigInt(1+i%5),q=W.map((r,j)=>r.map((v,k)=>wire(norm(rate*(v-(j===k?8n:0n)),8n))));
 const h=ids.map(z),g=ids.map(z);
 for(let j=n-1;j>=0;j--){
  if(targets.includes(j)){h[j]=[1n,1n];continue}
  if(W[j][j]===8n)continue;
  const d=[8n-W[j][j],8n];
  h[j]=div(h.slice(j+1).reduce((s,v,k)=>add(s,mul(v,[W[j][j+k+1],8n])),z()),d);
  g[j]=div(g.slice(j+1).reduce((s,v,k)=>add(s,mul(v,[W[j][j+k+1],8n])),h[j]),d);
 }
 const r=hit(matrix,targets.map(j=>j+1)),c=ch(q,targets.map(j=>j+1));
 for(const j of ids){
  eq(r.hittingProbabilities[j],wire(h[j]),'h');eq(c.hittingProbabilities[j],wire(h[j]),'CT h');hittingChecks++;
  const time=h[j][0]===h[j][1]?wire(g[j]):'infinity';
  eq(r.expectedTime[j],time,'unconditional');
  eq(r.conditionalExpectedTime[j],h[j][0]?wire(div(g[j],h[j])):null,'conditional');conditionalChecks++;
  eq(c.expectedTime[j],time==='infinity'?time:wire(div(g[j],[rate,1n])),'CT unconditional');
  eq(c.conditionalExpectedTime[j],h[j][0]?wire(div(div(g[j],h[j]),[rate,1n])):null,'CT conditional');ctmcChecks++;
 }
 // Independent uniformization coefficients from direct sequential row powers.
 const initial=ids.map(j=>j===0?'1':'0'),t='1/3',order=i%9,u=ct(q,initial,t,order);
 const rho=frac(u.uniformizationRate),r0=mul(rho,frac(t));let row=ids.map(j=>j===0?[1n,1n]:z()),term=[1n,1n],sum=row.slice();
 const R=q.map((r,j)=>r.map((v,k)=>rho[0]?add([j===k?1n:0n,1n],div(frac(v),rho)):[j===k?1n:0n,1n]));
 for(let k=1;k<=order;k++){
  row=ids.map(j=>row.reduce((s,v,l)=>add(s,mul(v,R[l][j])),z()));
  term=div(mul(term,r0),[BigInt(k),1n]);sum=sum.map((v,j)=>add(v,mul(term,row[j])));
 }
 sum.forEach((v,j)=>{check(same(frac(u.scaledDistribution[j]),v),'uniformization');uniformizationChecks++});
 // Independent lower bound on true omitted Poisson mass by summing 40 terms.
 const real=([a,b])=>Number(a)/Number(b),x=real(r0),bound=real(frac(u.errorBound));
 let tail=0,tk=Math.exp(-x);for(let k=1;k<=order+40;k++){tk*=x/k;if(k>order)tail+=tk}
 check(tail<=bound+1e-14,'numeric tail lower sum');cases++;
}
console.log(JSON.stringify({fixed,cases,hittingChecks,conditionalChecks,ctmcChecks,uniformizationChecks}));
