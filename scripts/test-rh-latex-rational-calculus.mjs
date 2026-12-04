import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const task=(kind,numerator,denominator,extra={})=>({op:'rational_function_'+kind,numerator,denominator,...extra});
const run=(...a)=>calculateExact(task(...a)).result;
const mul=(a,b)=>{const r=Array(a.length+b.length-1).fill(0n);a.forEach((x,i)=>b.forEach((y,j)=>r[i+j]+=x*y));return r};
const ev=(p,x)=>p.reduceRight((v,c)=>v*x+BigInt(c),0n);
const frac=s=>{const [n,d='1']=s.split('/');return [BigInt(n),BigInt(d)]};
const evR=(p,x)=>{let a=0n,b=1n;for(let i=p.length-1;i>=0;i--){const [c,d]=frac(p[i]);a=a*x*d+c*b;b*=d}return [a,b]};
test('315组构造函数的约分、左右极限及导数交叉核对',()=>{
 let cases=0;
 for(let root=-3;root<=3;root++)for(let a=1;a<=3;a++)for(let b=1;b<=3;b++)for(let c=-2;c<=2;c++){
  let n=[BigInt(c),1n],d=[1n];for(let k=0;k<a;k++)n=mul(n,[-BigInt(root),1n]);for(let k=0;k<b;k++)d=mul(d,[-BigInt(root),1n]);
  const N=n.map(String),D=d.map(String),s=run('simplify',N,D);assert.equal(s.certificate.reductionIdentityVerified,true);assert.deepEqual(s.domain.excludedZerosOf,D);
  const l=run('limit',N,D,{point:String(root)});assert.equal(l.defined,false);
  const o=a-b+(root+c===0?1:0);
  if(o>0)assert.equal(l.twoSided.value,'0');
  else if(!o)assert.equal(l.twoSided.value,String(root+c===0?1:root+c));
  else {const sign=root+c===0?1:Math.sign(root+c);assert.equal(l.right.kind,sign>0?'positive-infinity':'negative-infinity');assert.equal(l.left.kind,sign*((-o)%2?-1:1)>0?'positive-infinity':'negative-infinity')}
  const r=run('derivative',N,D,{order:1}),x=BigInt(root+1),pd=p=>p.slice(1).map((v,i)=>v*BigInt(i+1)),dv=ev(d,x),u=ev(pd(n),x)*dv-ev(n,x)*ev(pd(d),x);
  const [pn,pd1]=evR(r.derivative.numerator,x),[qn,qd]=evR(r.derivative.denominator,x);assert.equal(pn*qd*dv*dv,u*pd1*qn);cases++;
 }assert.equal(cases,315);
});
test('三阶导数、无穷极限及定义域',()=>{
 assert.deepEqual(run('derivative','1','x',{order:3}).derivative,{numerator:['-6'],denominator:['0','0','0','0','1']});
 assert.equal(run('limit','0','x',{point:'0'}).twoSided.value,'0');
 assert.equal(run('limit','x^2','x',{point:'negative-infinity'}).limit.kind,'negative-infinity');
 assert.equal(run('limit','x','x^2+1',{point:'positive-infinity'}).limit.value,'0');
 assert.equal(run('limit','2*x+1','3*x-1',{point:'negative-infinity'}).limit.value,'2/3');
 assert.equal(run('limit','1','x^2',{point:'0'}).twoSided.kind,'positive-infinity');
 assert.equal(run('limit','1','x',{point:'0'}).twoSided.kind,'does-not-exist');
});
test('渐近线、无理间断点、极点与可去间断点',()=>{
 const a=run('asymptotes','x^2-2','x-1',{bits:20});assert.deepEqual(a.asymptote.coefficients,['1','1']);assert.equal(a.discontinuities[0].poleOrder,1);
 const b=run('asymptotes','(x^2-2)*(x+1)','x^2-2',{bits:20});assert.equal(b.discontinuities.length,2);assert.ok(b.discontinuities.every(r=>r.classification==='removable-hole'&&r.extensionValue.kind==='algebraic-evaluation'));assert.equal(b.verticalAsymptoteRootIds.length,0);
 const c=run('asymptotes','0','x^2-2',{bits:20});assert.ok(c.discontinuities.every(r=>r.classification==='removable-hole'));
 const d=run('asymptotes','1','x^2+1',{bits:20});assert.equal(d.discontinuities.length,0);assert.equal(d.asymptote.kind,'horizontal');
 for(const bad of [task('simplify','1','0'),task('derivative','1','x',{order:4}),task('limit','1','x',{point:'NaN'}),task('asymptotes','1','x',{bits:33}),{...task('simplify','1','x'),extra:1}])assert.throws(()=>calculateExact(bad));
});
test('有理函数数学任务路由及权限',async()=>{
 const tasks=[task('simplify','x^2-1','x-1'),task('derivative','1','x',{order:2}),task('limit','1','x',{point:'0'}),task('asymptotes','x^2-2','x-1',{bits:12})].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('求有理函数渐近线'));assert.ok(!needsMathTools('不要计算，只排版有理函数'));
 const r=await runUnifiedMath({config:{},prompt:'计算有理函数导数与渐近线',exact:true,request:async()=>raw});assert.equal(r.planning,'completed');assert.equal(r.records.length,4);assert.equal(r.records[2].result.twoSided.kind,'does-not-exist');
});
