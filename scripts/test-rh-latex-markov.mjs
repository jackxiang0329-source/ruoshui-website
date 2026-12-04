import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let fail=false;try{fn()}catch{fail=true}check(fail,m)};
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const stationary=matrix=>calc({op:'markov_stationary',matrix}).result;
const entry=matrix=>calc({op:'markov_absorption',matrix}).result;
const transition=(matrix,initial,steps)=>calc({op:'markov_transition',matrix,initial,steps}).result;
const A=[['3/4','1/4'],['1/2','1/2']];
test('二状态不可约链平稳分布',()=>{const r=stationary(A);eq(r.stationaryExtremes[0].distribution,['2/3','1/3'],'pi');check(r.unique&&r.irreducible&&r.convergesForEveryInitial,'properties')});
test('两步概率与零步单位矩阵',()=>{eq(transition(A,['1','0'],2).distribution,['11/16','5/16'],'two');eq(transition(A,['1/3','2/3'],0).distribution,['1/3','2/3'],'zero')});
test('周期链唯一平稳但不保证收敛',()=>{const P=[['0','1'],['1','0']],r=stationary(P);eq(r.classes[0].period,2,'period');check(r.unique&&!r.convergesForEveryInitial,'periodic');eq(transition(P,['1','0'],31).distribution,['0','1'],'odd');eq(transition(P,['1','0'],32).distribution,['1','0'],'even')});
test('三周期与自环破周期',()=>{const P=[['0','1','0'],['0','0','1'],['1','0','0']];eq(stationary(P).classes[0].period,3,'cycle');P[2]=['1/2','0','1/2'];eq(stationary(P).classes[0].period,1,'aperiodic')});
test('多闭类、暂态与全部平稳分布',()=>{const P=[['1/2','1/4','1/4'],['0','1','0'],['0','0','1']],r=stationary(P),h=entry(P);eq(r.transientStates,[1],'transient');eq(r.stationaryExtremes.map(e=>e.distribution),[['0','1','0'],['0','0','1']],'extremes');check(!r.unique&&r.convergesForEveryInitial,'not unique');eq(h.entryProbabilities,[['1/2','1/2'],['1','0'],['0','1']],'entry');eq(h.expectedEntrySteps,['2','0','0'],'time')});
test('多状态闭类进入时间不是单状态命中时间',()=>{const P=[['0','1','0'],['0','0','1'],['0','1','0']],r=entry(P);eq(r.closedClasses,[{states:[2,3],closed:true,period:2}],'closed');eq(r.entryProbabilities,[['1'],['1'],['1']],'entry');eq(r.expectedEntrySteps,['1','0','0'],'time');check(!stationary(P).convergesForEveryInitial,'periodic closed')});
test('两个暂态状态的联立方程',()=>{const P=[['1/2','1/2','0'],['1/4','1/4','1/2'],['0','0','1']],r=entry(P);eq(r.expectedEntrySteps,['5','3','0'],'time')});
test('单位链与单状态链',()=>{const I=[['1','0'],['0','1']];eq(entry(I).expectedEntrySteps,['0','0'],'time');eq(stationary(I).stationaryExtremes.length,2,'extremes');eq(stationary([['1']]).stationaryExtremes[0].distribution,['1'],'singleton')});
test('非法随机矩阵及初始分布拒绝',()=>{for(const P of [[],Array(1),[['1/2']], [['-1','2'],['0','1']], [['1','0']],Array.from({length:9},()=>Array(9).fill('1/9')),[[,'1'],['0','1']]])rejects(()=>stationary(P),'matrix');for(const v of [[],['1/2','1/4'],Array(2)])rejects(()=>transition(A,v,2),'initial');for(const k of [-1,33,1.5,'2'])rejects(()=>transition(A,['1','0'],k),'steps');rejects(()=>calc({op:'markov_stationary',matrix:A,extra:1}),'extra')});
// Independent integer powers with common denominator 8; row multiplication,
// not production exponentiation by squaring.
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
const equalFrac=(s,a,b,m)=>{const [u,v]=frac(s);check(u*b===a*v,m)};
const mm=(a,b)=>a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>s+v*b[k][j],0n)));
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let transitionCases=0,powerChecks=0,distributionChecks=0,stationaryCases=0,entryCases=0;
for(let i=0;i<80;i++){
 const n=1+i%8,k=i%9,weights=Array.from({length:n},()=>{const r=Array(n).fill(0n);for(let j=0;j<8;j++)r[next()%n]++;return r});
 const P=weights.map(r=>r.map(v=>v+'/8')),v=Array(n).fill(0n);for(let j=0;j<8;j++)v[next()%n]++;
 const result=transition(P,v.map(x=>x+'/8'),k);
 let M=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>r===c?1n:0n));
 for(let j=0;j<k;j++)M=mm(M,weights);
 const den=8n**BigInt(k),dist=mm([v],M)[0];
 M.forEach((r,j)=>r.forEach((x,l)=>{equalFrac(result.transitionPower[j][l],x,den,'power');powerChecks++}));
 dist.forEach((x,j)=>{equalFrac(result.distribution[j],x,8n*den,'distribution');distributionChecks++});transitionCases++;
 // Symmetric cycle random walks with self loops have uniform stationary distribution.
 const W=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>BigInt((r===c?2:0)+((r+1)%n===c?1:0)+((r+n-1)%n===c?1:0))));
 const st=stationary(W.map(r=>r.map(x=>x+'/4')));
 check(st.irreducible&&st.unique&&st.convergesForEveryInitial,'cycle properties');
 st.stationaryExtremes[0].distribution.forEach(x=>equalFrac(x,1n,BigInt(n),'uniform'));stationaryCases++;
 // Pure forward chain: holding probability 1/2 followed by deterministic next state,
 // ending with two absorbing choices of known weights.
 const m=3+i%6,Q=Array.from({length:m},()=>Array(m).fill('0'));
 for(let j=0;j<m-3;j++){Q[j][j]='1/2';Q[j][j+1]='1/2'}
 const u=BigInt(i%7+1),last=m-3;Q[last][last]='1/2';Q[last][m-2]=u+'/16';Q[last][m-1]=(8n-u)+'/16';
 Q[m-2][m-2]='1';Q[m-1][m-1]='1';
 const h=entry(Q);
 for(let j=0;j<=last;j++){equalFrac(h.entryProbabilities[j][0],u,8n,'entry left');equalFrac(h.entryProbabilities[j][1],8n-u,8n,'entry right');eq(h.expectedEntrySteps[j],String(2*(last-j+1)),'waiting time')}
 entryCases++;
}
console.log(JSON.stringify({fixed,transitionCases,powerChecks,distributionChecks,stationaryCases,entryCases}));
