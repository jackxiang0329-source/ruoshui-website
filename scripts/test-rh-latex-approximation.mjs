import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result;
test('精确插值和最小二乘',()=>{
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){const points=[-2,-1,0,1,2].map(x=>[String(x),String(a*x*x+b*x+2)]),expected=['2',String(b),String(a)];while(expected.length>1&&expected.at(-1)==='0')expected.pop();assert.deepEqual(calc({op:'polynomial_interpolation',points}).coefficients,expected);assert.deepEqual(calc({op:'polynomial_least_squares',points,degree:2}).coefficients,expected)}
 assert.throws(()=>calc({op:'polynomial_interpolation',points:[['0','1'],['0','2']]}));
 assert.equal(calc({op:'polynomial_least_squares',points:[['0','1'],['0','2']],degree:1}).kind,'unresolved');
});
test('Padé 与正交多项式',()=>{
 const r=calc({op:'pade_approximant',m:1,n:1,series:['1','1','1/2']});assert.deepEqual(r.numerator.coefficients,['1','1/2']);assert.deepEqual(r.denominator.coefficients,['1','-1/2']);
 let f=1n;const series=Array.from({length:25},(_,i)=>{if(i)f*=BigInt(i);return '1/'+f});assert.equal(calc({op:'pade_approximant',m:0,n:24,series}).certificate.seriesMatchedThroughDegree,24);
 for(const family of ['legendre','chebyshev-t','chebyshev-u','hermite-probabilists'])for(let degree=0;degree<=16;degree++)assert.equal(calc({op:'orthogonal_polynomial',family,degree}).certificate.differentialIdentityVerified,true);
 assert.deepEqual(calc({op:'orthogonal_polynomial',family:'legendre',degree:2}).coefficients,['-1/2','0','3/2']);
});
test('复根圆盘与严格 Simpson',()=>{
 for(let k=0;k<=8;k++){const coefficients=Array.from({length:9},(_,i)=>[i===k?'100':i===8?'1':'0','0']);assert.equal(calc({op:'complex_root_disk',coefficients,center:['0','0'],radius:'1',count:k}).rootCountWithMultiplicity,k)}
 assert.equal(calc({op:'complex_root_disk',coefficients:[['-1','0'],['1','0']],center:['0','0'],radius:'1',count:1}).kind,'unresolved');
 const task={op:'rational_simpson',numerator:'1',denominator:'x^2+1',lower:'0',upper:'1',bits:24,maxPanels:128},r=calc(task),num=s=>{const [a,b='1']=s.split('/');return Number(a)/Number(b)};
 assert.equal(r.certificate.targetReached,true);assert.ok(num(r.enclosure.lower)<=Math.PI/4&&num(r.enclosure.upper)>=Math.PI/4);
 assert.equal(calc({...task,denominator:'x'}).kind,'divergent-improper-integral');
 assert.equal(calc({...task,numerator:'x',denominator:'x'}).value,'1');
});
test('六接口统一授权与调度',async()=>{
 const tasks=[{op:'polynomial_interpolation',points:[['0','1'],['1','2']]},{op:'polynomial_least_squares',points:[['0','1'],['1','2']],degree:1},{op:'pade_approximant',m:1,n:1,series:['1','1','1/2']},{op:'orthogonal_polynomial',family:'legendre',degree:4},{op:'complex_root_disk',coefficients:[['-1','0'],['1','0']],center:['0','0'],radius:'2',count:1},{op:'rational_simpson',numerator:'1',denominator:'x^2+1',lower:'0',upper:'1',bits:12,maxPanels:64}].map(task=>({tool:'exact',task})),raw=JSON.stringify({tasks});
 assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));const r=await runUnifiedMath({config:{},prompt:'数学计算',exact:true,request:async()=>raw});assert.equal(r.records.length,6);assert.ok(r.records.every(v=>v.result!==undefined&&!v.error));
});
