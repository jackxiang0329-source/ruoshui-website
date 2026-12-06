import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let bad=false;try{fn()}catch{bad=true}check(bad,m)};
let fixed=0;
const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
const ode=(matrix,initial,forcing,initialTime='0')=>calc({op:'forced_ode_exact',matrix,initial,forcing,initialTime});
const taylor=(matrix,initial,forcing,order,initialTime='0')=>calc({op:'forced_ode_taylor',matrix,initial,forcing,order,initialTime});
const A=[['2','1'],['0','2']],v=['1','3'],f=[['1','0']];
test('常数外力一阶解析解',()=>eq(ode([['2']],['0'],[['1']]).result.terms,[{lambda:'0',coefficients:[['-1/2']]},{lambda:'2',coefficients:[['1/2']]}],'scalar'));
test('非零初始时刻及一次外力',()=>{const r=ode([['1']],['0'],[['0'],['1']],'3/2').result;eq(r.terms,[{lambda:'0',coefficients:[['-1'],['-1']]},{lambda:'1',coefficients:[['1']]}],'linear force');eq(r.initialTime,'3/2','time')});
test('零矩阵积分共振',()=>eq(ode([['0']],['2'],[['3'],['4']]).result.terms,[{lambda:'0',coefficients:[['2'],['3'],['2']]}],'integral'));
test('幂零矩阵高阶共振',()=>{const r=ode([['0','1'],['0','0']],['0','0'],[['0','1']]).result;eq(r.terms,[{lambda:'0',coefficients:[['0','0'],['0','1'],['1/2','0']]}],'nilpotent')});
test('齐次退化和零外力',()=>{const r=ode(A,v,[['0','0']]).result;eq(r.terms,calc({op:'linear_ode_exact',matrix:A,initial:v,initialTime:'0'}).result.terms,'homogeneous');eq(ode(A,['0','0'],[['0','0']]).result.terms,[],'zero')});
test('混合零谱与非零谱',()=>{const r=ode([['0','0'],['0','-1']],['1','0'],[['2','3']]).result;eq(r.terms,[{lambda:'-1',coefficients:[['0','-3']]},{lambda:'0',coefficients:[['1','3'],['2','0']]}],'mixed');check(r.certificate.forcingVerified,'certificate')});
test('非有理谱保留未解决状态',()=>{const r=ode([['0','-1'],['1','0']],['0','0'],[['1','0']]);check(r.status==='unresolved'&&!Object.hasOwn(r.result,'terms'),'unresolved')});
test('非有理谱的精确外力级数',()=>{const r=taylor([['0','-1'],['1','0']],['0','0'],[['1','0']],4).result;eq(r.coefficientVectors,[['0','0'],['1','0'],['0','1/2'],['-1/6','0'],['0','-1/24']],'series');check(!r.terminationCertified,'truncation')});
test('终止判据不能忽略高阶外力',()=>{const r=taylor([['0']],['0'],[['0'],['0'],['1']],1).result;check(!r.terminationCertified,'future forcing');const q=taylor([['0']],['0'],[['0'],['0'],['1']],3).result;check(q.terminationCertified,'finite');eq(q.coefficientVectors,[['0'],['0'],['0'],['1/3']],'coefficients')});
test('最高8次外力和8阶幂零系统',()=>{const N=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>j===i+1?'1':'0')),z=Array(8).fill('0'),g=Array.from({length:9},(_,i)=>i===8?[...Array(7).fill('0'),'1']:z);const r=ode(N,z,g).result;check(r.terms[0].coefficients.length===17,'degree16');const t=taylor(N,z,g,16).result;eq(r.terms[0].coefficients,t.coefficientVectors,'finite agreement');check(t.terminationCertified,'termination')});
test('参数边界与稀疏外力拒绝',()=>{for(const g of [[],Array(1),[['1']],Array(10).fill(f[0]),[['1','1/0']],[[,'1']]])rejects(()=>ode(A,v,g),'forcing');rejects(()=>taylor(A,v,f,33),'order');rejects(()=>ode(A,v,f,'bad'),'time');rejects(()=>calc({op:'forced_ode_exact',matrix:A,initial:v,initialTime:'0',forcing:f,extra:1}),'extra')});
// Independent derivative recurrence with exact reduced fractions.
function norm(a,b){let x=a<0n?-a:a,y=b;while(y){const t=x%y;x=y;y=t}return [a/x,b/x]}
const frac=s=>{const [a,b='1']=s.split('/');return norm(BigInt(a),BigInt(b))};
const add=([a,b],[c,d])=>norm(a*d+b*c,b*d),mul=([a,b],[c,d])=>norm(a*c,b*d),same=([a,b],[c,d])=>a*d===b*c;
const fact=k=>{let p=1n;for(let i=2;i<=k;i++)p*=BigInt(i);return p};
const mv=(m,v)=>m.map(r=>r.reduce((s,c,j)=>add(s,mul(c,v[j])),[0n,1n]));
function derivative(terms,n,k){const r=Array.from({length:n},()=>[0n,1n]);for(const t of terms)for(let j=0;j<t.coefficients.length&&j<=k;j++){const [a,b]=frac(t.lambda),scale=mul([fact(k)/fact(k-j),1n],[a**BigInt(k-j),b**BigInt(k-j)]);t.coefficients[j].forEach((v,i)=>{r[i]=add(r[i],mul(scale,frac(v)))})}return r}
let seed=1204;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>8};
let systems=0,derivativeChecks=0,taylorChecks=0;
for(let i=0;i<80;i++){
 const n=1+i%8,M=Array.from({length:n},()=>Array(n).fill(0n));let at=0;
 while(at<n){const size=1+next()%Math.min(4,n-at),lambda=[-2n,0n,3n][next()%3];for(let j=0;j<size;j++){M[at+j][at+j]=lambda;if(j+1<size)M[at+j][at+j+1]=1n}at+=size}
 for(let s=0;s<n+1&&n>1;s++){const j=next()%n,k=(j+1+next()%(n-1))%n,t=BigInt(next()%3-1);for(let l=0;l<n;l++)M[j][l]+=t*M[k][l];for(let l=0;l<n;l++)M[l][k]-=t*M[l][j]}
 const matrix=M.map(r=>r.map(v=>String(v)+'/3')),initial=Array.from({length:n},()=>String(next()%9-4)+'/5'),forcing=Array.from({length:1+i%9},()=>Array.from({length:n},()=>String(next()%7-3)+'/7'));
 const r=ode(matrix,initial,forcing,'-2/7').result,t=taylor(matrix,initial,forcing,12,'-2/7').result;
 check(r.kind==='exact-forced-exponential-polynomial'&&r.certificate.forcingVerified,'solution '+i);
 const m=matrix.map(row=>row.map(frac));let d=initial.map(frac);
 for(let k=0;k<=12;k++){
  check(derivative(r.terms,n,k).every((v,j)=>same(v,d[j])),'derivative '+i+'/'+k);derivativeChecks++;
  check(t.coefficientVectors[k].every((v,j)=>same(mul(frac(v),[fact(k),1n]),d[j])),'Taylor '+i+'/'+k);taylorChecks++;
  d=mv(m,d).map((v,j)=>add(v,forcing[k]?mul(frac(forcing[k][j]),[fact(k),1n]):[0n,1n]));
 }
 systems++;
}
console.log(JSON.stringify({fixed,systems,derivativeChecks,taylorChecks}));

import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
test('非齐次系统授权与参数白名单',()=>{
 const tasks=[{op:'forced_ode_exact',matrix:A,initial:v,initialTime:'0',forcing:f},{op:'forced_ode_taylor',matrix:A,initial:v,initialTime:'0',forcing:f,order:4}];
 for(const task of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');
  check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  const missing={...task};delete missing.forcing;
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:missing}]}),{exact:true}),'missing forcing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:'x'}}]}),{exact:true}),'extra');
 }
 check(needsMathTools('求受迫振动响应')&&needsMathTools('polynomial forcing'),'intent');
 check(!needsMathTools('不要计算，只排版非齐次方程'),'opt out');
});
const tasks=[{tool:'exact',task:{op:'forced_ode_exact',matrix:A,initial:v,initialTime:'0',forcing:f}},{tool:'exact',task:{op:'forced_ode_taylor',matrix:A,initial:v,initialTime:'0',forcing:f,order:4}}];
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'求非齐次线性系统外力响应',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('forced_ode_exact'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===2&&report.records[0].result.certificate.forcingVerified&&report.records[1].result.order===4,'dispatch');
const partial=await runUnifiedMath({config:{},prompt:'求外力响应',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,matrix:[['0','-1'],['1','0']]}},tasks[1]]})});
check(partial.records[0].status==='unresolved'&&!Object.hasOwn(partial.records[0].result,'terms')&&partial.records[1].result.order===4,'unresolved isolation');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',unresolvedIsolation:'passed'}));
