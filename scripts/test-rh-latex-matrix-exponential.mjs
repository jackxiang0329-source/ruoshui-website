import {calculateExact as calc} from '../cloudflare-rh/src/latex-ai-exact.js';
const check=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
const rejects=(fn,m)=>{let bad=false;try{fn()}catch{bad=true}check(bad,m)};
const q=matrix=>calc({op:'matrix_exponential_quadratic',matrix}),t=(matrix,time,order)=>calc({op:'matrix_exponential_taylor',matrix,time,order}).result;
const R=[['0','-1'],['1','0']],N=[['0','1'],['0','0']],I=[['1','0'],['0','1']];
let fixed=0;const test=(m,fn)=>{fn();fixed++;console.log('PASS '+m)};
test('旋转系统实三角解析式',()=>{const r=q(R).result;eq([r.alpha,r.delta,r.family],['0','-1','trigonometric'],'spectrum');eq(r.shiftedMatrix,R,'shifted')});
test('阻尼振荡及非单位频率',()=>{const r=q([['-2','-3'],['3','-2']]).result;eq([r.alpha,r.delta,r.family],['-2','-9','trigonometric'],'damped')});
test('无理实特征值双曲解析式',()=>{const r=q([['0','2'],['1','0']]).result;eq([r.alpha,r.delta,r.family],['0','2','hyperbolic'],'irrational')});
test('标量与重根 Jordan',()=>{eq(q([['2']]).result.delta,'0','scalar');eq(q([['2','1'],['0','2']]).result.shiftedMatrix,N,'Jordan')});
test('高于二次最小多项式不伪造解',()=>{const r=q([['1','0','0'],['0','2','0'],['0','0','3']]);check(r.status==='unresolved'&&!Object.hasOwn(r.result,'formula'),'unresolved')});
test('零时间与幂零终止',()=>{eq(t(R,'0',0).matrix,I,'zero time');eq(t(R,'0',0).errorBound,'0','zero bound');const r=t(N,'-2',1);eq(r.matrix,[['1','-2'],['0','1']],'nilpotent');eq(r.errorBound,'0','exact')});
test('旋转矩阵精确截断与尾项界',()=>{const r=t(R,'1',2);eq(r.matrix,[['1/2','-1'],['1','1/2']],'sum');eq(r.errorBound,'2/9','geometric bound')});
test('过大比率不得伪造误差界',()=>{const r=t([['10']],'1',2);eq(r.errorBound,null,'no bound');check(!r.certificate.boundCertified,'unverified')});
test('负时间使用绝对范数',()=>{const r=t([['2']],'-1/2',2);eq(r.matrix,[['1/2']],'sum');eq(r.errorBound,'2/9','bound')});
test('参数及资源边界',()=>{for(const order of [-1,33,1.5,'2'])rejects(()=>t(R,'1',order),'order');rejects(()=>t(R,'1/0',2),'time');rejects(()=>q([['1','2']]),'square');rejects(()=>calc({op:'matrix_exponential_quadratic',matrix:R,extra:1}),'extra')});
// Independent integer reference: N^2=delta I, coefficient recurrence
// of e^(alpha*t)(C I+S N), compared with repeated integer matrix powers.
const mm=(a,b)=>a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>s+v*b[k][j],0n)));
const id=n=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1n:0n));
const binom=(n,k)=>{let v=1n;for(let j=1;j<=k;j++)v=v*BigInt(n-j+1)/BigInt(j);return v};
const fact=k=>{let f=1n;for(let j=2;j<=k;j++)f*=BigInt(j);return f};
const frac=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};
let cases=0,derivatives=0,tailChecks=0;
for(let i=0;i<72;i++){
 const n=2*(1+i%4),alpha=BigInt(i%7-3),delta=BigInt(i%9-4),B=Array.from({length:n},()=>Array(n).fill(0n));
 for(let j=0;j<n;j+=2){B[j][j+1]=delta;B[j+1][j]=1n}
 for(let j=0;j<n;j++){const k=(j+1)%n;for(let l=0;l<n;l++)B[j][l]+=B[k][l];for(let l=0;l<n;l++)B[l][k]-=B[l][j]}
 const A=B.map((r,j)=>r.map((v,k)=>v+(j===k?alpha:0n))),matrix=A.map(r=>r.map(String)),r=q(matrix).result;
 eq(r.alpha,String(alpha),'alpha');eq(r.delta,String(delta),'delta');eq(r.shiftedMatrix,B.map(row=>row.map(String)),'shift');
 let p=id(n);
 for(let k=0;k<=12;k++){
  let c=0n,s=0n;for(let j=0;j<=k;j++){const w=binom(k,j)*alpha**BigInt(k-j)*delta**BigInt(Math.floor(j/2));if(j%2)s+=w;else c+=w}
  check(p.every((row,j)=>row.every((v,l)=>v===(j===l?c:0n)+s*B[j][l])),'derivative');derivatives++;p=mm(p,A);
 }
 // For rational t=1/64, compare the order 12 truncation with independent
 // exact common-denominator sequential powers, and verify the bound formula.
 const time='1/64',order=12,out=t(matrix,time,order),den=fact(order)*64n**BigInt(order),sum=Array.from({length:n},()=>Array(n).fill(0n));
 p=id(n);
 for(let k=0;k<=order;k++){const scale=den/(fact(k)*64n**BigInt(k));for(let j=0;j<n;j++)for(let l=0;l<n;l++)sum[j][l]+=scale*p[j][l];p=mm(p,A)}
 for(let j=0;j<n;j++)for(let l=0;l<n;l++){const [u,v]=frac(out.matrix[j][l]);check(u*den===v*sum[j][l],'exact truncation')}
 const norm=A.reduce((m,row)=>{const v=row.reduce((s,x)=>s+(x<0n?-x:x),0n);return v>m?v:m},0n);
 if(out.boundMethod==='geometric-tail'){
  const [u,v]=frac(out.errorBound),num=norm**13n*14n*64n,d=fact(13)*64n**13n*(14n*64n-norm);
  check(u*d===v*num,'independent bound');tailChecks++;
 }else check(out.boundMethod==='exact-termination','expected bound');
 cases++;
}
console.log(JSON.stringify({fixed,cases,derivatives,tailChecks}));

import {EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
test('矩阵指数规划白名单与明确拒绝计算',()=>{
 const tasks=[{op:'matrix_exponential_quadratic',matrix:R},{op:'matrix_exponential_taylor',matrix:R,time:'1',order:12}];
 for(const task of tasks){
  const raw=JSON.stringify({tasks:[{tool:'exact',task}]});
  eq(parseUnifiedPlan(raw,{exact:true}),[{tool:'exact',task}],'plan');
  rejects(()=>parseUnifiedPlan(raw,{}),'disabled');
  check(EXACT_PLAN_PROMPT.includes(task.op),'prompt');
  const missing={...task};delete missing.matrix;
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:missing}]}),{exact:true}),'missing');
  rejects(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{...task,extra:1}}]}),{exact:true}),'extra');
 }
 check(needsMathTools('求简谐振动解析解')&&needsMathTools('state transition matrix'),'intent');
 check(!needsMathTools('不要计算，仅排版状态转移矩阵'),'opt out');
});
const tasks=[{tool:'exact',task:{op:'matrix_exponential_quadratic',matrix:R}},{tool:'exact',task:{op:'matrix_exponential_taylor',matrix:R,time:'1',order:12}}];
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'计算阻尼振荡与矩阵指数',exact:true,request:async({messages})=>{calls++;check(messages[0].content.includes('matrix_exponential_taylor'),'prompt');return JSON.stringify({tasks})}});
check(calls===1&&report.planning==='completed'&&report.records.length===2&&report.records[0].result.family==='trigonometric'&&report.records[1].result.certificate.boundCertified,'dispatch');
const mixed=await runUnifiedMath({config:{},prompt:'求矩阵指数',exact:true,request:async()=>JSON.stringify({tasks:[{...tasks[0],task:{...tasks[0].task,matrix:[['1','0','0'],['0','2','0'],['0','0','3']]}},{...tasks[1],task:{...tasks[1].task,time:'100'}},tasks[1]]})});
check(mixed.records[0].status==='unresolved'&&!Object.hasOwn(mixed.records[0].result,'formula'),'unresolved isolation');
check(mixed.records[1].result.errorBound===null&&!mixed.records[1].result.certificate.boundCertified,'uncertified tail');
check(mixed.records[2].result.certificate.boundCertified,'subsequent task');
console.log(JSON.stringify({totalFixed:fixed,dispatch:'passed',unresolvedIsolation:'passed'}));
