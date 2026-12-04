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
