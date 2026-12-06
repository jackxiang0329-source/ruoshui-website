import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const mul=(a,b)=>{const r=Array(a.length+b.length-1).fill(0n);a.forEach((v,i)=>b.forEach((w,j)=>r[i+j]+=v*w));return r};
const cnt=(p,a,b)=>({op:'polynomial_real_root_count',polynomial:p.map(String),lower:String(a),upper:String(b)});
const iso=(p,bits=12)=>({op:'polynomial_real_root_isolation',polynomial:p.map(String),bits});
const calc=t=>calculateExact(t).result;
const frac=x=>{const [a,b='1']=x.split('/');return [BigInt(a),BigInt(b)]};
const cmp=(s,t)=>{const [a,b]=frac(s),[c,d]=frac(t);return a*d-c*b};
test('168个构造多项式、7560个闭区间重根计数与隔离',()=>{
 let checks=0,isolations=0;
 for(let i=-3;i<=3;i++)for(let j=i;j<=3;j++)for(let m=1;m<=3;m++)for(let n=1;n<=2;n++){
  let p=[1n];for(let k=0;k<m;k++)p=mul(p,[-BigInt(i),1n]);for(let k=0;k<n;k++)p=mul(p,[-BigInt(j),1n]);p=mul(p,[1n,0n,1n]);
  for(let a=-4;a<=4;a++)for(let b=a;b<=4;b++){const r=calc(cnt(p,a,b)),x=i>=a&&i<=b,y=j>=a&&j<=b;assert.equal(r.distinctRoots,Number(x)+Number(y&&i!==j));assert.equal(r.rootsWithMultiplicity,(x?m:0)+(y?n:0));checks++}
  const r=calc(iso(p));assert.equal(r.distinctRoots,i===j?1:2);assert.equal(r.rootsWithMultiplicity,m+n);assert.equal(r.nonRealRootsWithMultiplicity,2);assert.equal(r.certificate.complete,true);
  const expected=i===j?[[i,m+n]]:[[i,m],[j,n]];
  r.roots.forEach((v,k)=>{const [root,order]=expected[k];assert.ok(cmp(v.lower,String(root))<=0n&&cmp(v.upper,String(root))>=0n);assert.equal(v.rootsWithMultiplicity,order);assert.ok(cmp(v.width,'1/4096')<=0n)});isolations++;
 }
 assert.equal(checks,7560);assert.equal(isolations,168);
});
test('无理根、极近根、分数根、常数和非法输入',()=>{
 const r=calc(iso([-2,0,1],32));assert.equal(r.distinctRoots,2);
 for(const [i,v] of r.roots.entries()){assert.equal(v.exact,false);const square=s=>{const [a,b]=frac(s);return a*a-2n*b*b};assert.ok(i===0?square(v.lower)>=0n&&square(v.upper)<=0n:square(v.lower)<=0n&&square(v.upper)>=0n);assert.ok(cmp(v.width,'1/4294967296')<=0n)}
 assert.equal(calc(iso([0,-1,10n**50n],32)).certificate.complete,true);
 assert.equal(calc(iso([2,0,-1])).distinctRoots,2);
 assert.equal(calc(iso([1])).distinctRoots,0);
 assert.equal(calc(cnt(['-1/3',1],'1/3','1/3')).distinctRoots,1);
 assert.equal(calc({...iso([1]),polynomial:'(x-1)^2*(x+2)'}).rootsWithMultiplicity,3);
 for(const task of [iso([0]),iso([1,1],33),cnt([1,1],2,1),{...iso([1,1]),extra:true},iso(Array(18).fill(1))])assert.throws(()=>calc(task));
});
test('Sturm 任务授权、AI 路由与不计算意图',async()=>{
 const tasks=[cnt([-2,0,1],-2,2),iso([-2,0,1])].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks){assert.ok(EXACT_PLAN_PROMPT.includes(task.op));assert.throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:{op:task.op}}]}),{exact:true}))}
 assert.ok(needsMathTools('求多项式实根隔离'));assert.ok(!needsMathTools('不要计算，只排版实根隔离'));
 const r=await runUnifiedMath({config:{},prompt:'求实根个数和实根隔离',exact:true,request:async()=>raw});assert.equal(r.planning,'completed');assert.equal(r.records.length,2);assert.equal(r.records[0].result.distinctRoots,2);assert.equal(r.records[1].result.certificate.complete,true);
});
