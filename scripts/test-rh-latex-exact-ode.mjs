import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let bad=false;try{fn()}catch{bad=true}check(bad,m)};
let fixed=0;
const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const ode=(matrix,initial,initialTime='0')=>calc({op:'linear_ode_exact',matrix,initial,initialTime});
const taylor=(matrix,initial,order,initialTime='0')=>calc({op:'linear_ode_taylor',matrix,initial,initialTime,order});
const stability=matrix=>calc({op:'linear_system_stability',matrix});
const A=[['2','1'],['0','2']],v=['1','3'];
test('Jordan 块精确解析解与非零初始时刻',()=>{const r=ode(A,v,'3/2').result;eq(r.terms,[{lambda:'2',coefficients:[['1','3'],['3','0']]}],'exponential polynomial');eq(r.initialTime,'3/2','t0');check(r.certificate.initialVerified&&r.certificate.coefficientRecurrenceVerified,'certificate')});
test('不同有理特征值与零投影',()=>{const r=ode([['-1','1'],['0','2']],['1','3']).result;eq(r.terms,[{lambda:'2',coefficients:[['1','3']]}],'zero projection omitted')});
test('零初值的空和解',()=>{const r=ode(A,['0','0']).result;eq(r.terms,[],'zero solution');check(r.certificate.initialVerified,'initial')});
test('有理混合分母系数',()=>{const r=ode([['1/2','2/3'],['0','1/2']],['1/3','3/4']).result;eq(r.terms,[{lambda:'1/2',coefficients:[['1/3','3/4'],['1/2','0']]}],'fractions')});
test('非有理谱不返回伪造解析解',()=>{const r=ode([['0','-1'],['1','0']],['1','0']);check(r.status==='unresolved'&&r.result.kind==='unresolved'&&!Object.hasOwn(r.result,'terms'),'unresolved')});
test('旋转系统精确 Taylor 系数',()=>{const r=taylor([['0','-1'],['1','0']],['1','0'],6).result;eq(r.coefficientVectors,[['1','0'],['0','1'],['-1/2','0'],['0','-1/6'],['1/24','0'],['0','1/120'],['-1/720','0']],'sin cos');check(!r.terminationCertified&&r.kind==='taylor-truncation','truncation')});
test('幂零系统 Taylor 终止',()=>{const N=[['0','1','0'],['0','0','1'],['0','0','0']];const r=taylor(N,['0','0','2'],2).result;eq(r.coefficientVectors,[['0','0','2'],['0','2','0'],['1','0','0']],'nilpotent');check(r.terminationCertified,'finite');check(!taylor(N,['0','0','2'],1).result.terminationCertified,'early truncation');check(taylor(N,['0','0','0'],0).result.terminationCertified,'zero initial')});
test('连续系统稳定性与零特征值 Jordan 块',()=>{eq(stability([['-2','1'],['0','-2']]).result.classification,'asymptotically-stable','negative');eq(stability([['0','0'],['0','-2']]).result.classification,'stable-not-asymptotic','semisimple zero');eq(stability([['0','1'],['0','0']]).result.classification,'unstable','zero Jordan');eq(stability(A).result.classification,'unstable','positive');check(stability([['0','-1'],['1','0']]).status==='unresolved','unknown spectrum')});
test('参数白名单与资源限制',()=>{for(const x of [[],['1'],['1','1/0'],Array(2)])rejects(()=>ode(A,x),'initial');for(const x of [-1,33,1.2,'2'])rejects(()=>taylor(A,v,x),'order');rejects(()=>ode(A,v,'bad'),'time');rejects(()=>calc({op:'linear_ode_exact',matrix:A,initial:v,initialTime:'0',extra:1}),'extra');rejects(()=>stability([['1','2']]),'shape')});
test('32阶精确 Taylor 与非零初始时刻',()=>{const r=taylor([['1']],['1'],32,'-2/7').result;eq(r.coefficientVectors[32],['1/263130836933693530167218012160000000'],'32 factorial');eq(r.initialTime,'-2/7','initial time');check(!r.terminationCertified,'not finite')});
// Independent rational oracle with reduction after every operation.
function normalize(a,b){let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return normalize(BigInt(a),BigInt(b))};
const plus=([a,b],[c,d])=>normalize(a*d+b*c,b*d),times=([a,b],[c,d])=>normalize(a*c,b*d),same=([a,b],[c,d])=>a*d===b*c;
const vv=(a,v)=>a.map(r=>r.reduce((s,c,j)=>plus(s,times(c,v[j])),[0n,1n]));
const fact=k=>{let f=1n;for(let i=2;i<=k;i++)f*=BigInt(i);return f};
const power=([a,b],k)=>[a**BigInt(k),b**BigInt(k)];
function derivative(terms,n,k){
 const r=Array.from({length:n},()=>[0n,1n]);
 for(const term of terms)for(let j=0;j<term.coefficients.length&&j<=k;j++){
  const scale=times([fact(k)/fact(k-j),1n],power(frac(term.lambda),k-j));
  term.coefficients[j].forEach((v,i)=>{r[i]=plus(r[i],times(scale,frac(v)))});
 }
 return r;
}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let systems=0,derivativeChecks=0,taylorChecks=0,stabilityChecks=0;
for(let i=0;i<80;i++){
 const n=1+i%8,blocks=[],M=Array.from({length:n},()=>Array(n).fill(0n));let at=0;
 while(at<n){const size=1+next()%Math.min(4,n-at),lambda=[-2n,0n,3n][next()%3];blocks.push({lambda,size});for(let j=0;j<size;j++){M[at+j][at+j]=lambda;if(j+1<size)M[at+j][at+j+1]=1n}at+=size}
 for(let s=0;s<n+1&&n>1;s++){const j=next()%n,k=(j+1+next()%(n-1))%n,t=BigInt(next()%3-1);for(let l=0;l<n;l++)M[j][l]+=t*M[k][l];for(let l=0;l<n;l++)M[l][k]-=t*M[l][j]}
 const matrix=M.map(r=>r.map(v=>String(v)+'/3')),initial=Array.from({length:n},()=>String(next()%9-4)+'/5');
 const r=ode(matrix,initial,'-2/7').result,series=taylor(matrix,initial,12,'-2/7').result;
 check(r.kind==='exact-exponential-polynomial','solution kind '+i);
 const m=matrix.map(row=>row.map(frac));let d=initial.map(frac);
 for(let k=0;k<=12;k++){
  const found=derivative(r.terms,n,k);check(found.every((v,j)=>same(v,d[j])),'independent derivative '+i+'/'+k);derivativeChecks++;
  check(series.coefficientVectors[k].every((v,j)=>same(times(frac(v),[fact(k),1n]),d[j])),'independent Taylor '+i+'/'+k);taylorChecks++;
  d=vv(m,d);
 }
 const expected=blocks.some(b=>b.lambda>0n||b.lambda===0n&&b.size>1)?'unstable':blocks.every(b=>b.lambda<0n)?'asymptotically-stable':'stable-not-asymptotic';
 eq(stability(matrix).result.classification,expected,'known Jordan stability '+i);stabilityChecks++;systems++;
}
console.log(JSON.stringify({fixed,systems,derivativeChecks,taylorChecks,stabilityChecks}));

import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
test('智能规划及显式不计算意图',()=>{const tasks=[{op:'linear_ode_exact',matrix:A,initial:v,initialTime:'0'},{op:'linear_ode_taylor',matrix:A,initial:v,initialTime:'0',order:6},{op:'linear_system_stability',matrix:A}];for(const task of tasks){const raw=JSON.stringify({tasks:[{tool:'exact',task}]});eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'allowlist');rejects(()=>parseUnifiedPlan(raw,{}),'disabled');check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');const missing={...task};delete missing.matrix;rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:missing}]}),{exact:true}),'missing')}check(needsMathTools('分析动力系统渐近稳定性')&&needsMathTools('matrix exponential'),'intent');check(!needsMathTools('不要计算，只排版常微分方程'),'opt out')});
const tasks=[{tool:'exact',task:{op:'linear_ode_exact',matrix:A,initial:v,initialTime:'0'}},{tool:'exact',task:{op:'linear_ode_taylor',matrix:A,initial:v,initialTime:'0',order:4}},{tool:'exact',task:{op:'linear_system_stability',matrix:A}}];
const result=await runUnifiedMath({config:{},prompt:'求常系数线性微分方程组并判断稳定性',exact:true,request:async()=>JSON.stringify({tasks})});
check(result.planning==='completed'&&result.records.length===3&&result.records[0].result.certificate.initialVerified&&result.records[2].result.classification==='unstable','dispatch');
const mixed=await runUnifiedMath({config:{},prompt:'求矩阵指数',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,matrix:[['0','-1'],['1','0']]}},tasks[1]]})});
check(mixed.records[0].status==='unresolved'&&mixed.records[1].result.order===4,'unresolved isolation');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',unresolvedIsolation:'passed'}));
