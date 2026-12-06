import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result,t=(coefficient,...powers)=>({coefficient:String(coefficient),powers}),c=(a,b)=>[String(a),String(b)];
const cx={op:'complex_linear_system',matrix:[[c(1,1),c(1,0)],[c(0,0),c(1,0)]],rhs:[c(2,1),c(1,0)]};
const nt={op:'polynomial_interval_newton',polynomial:'x^2-2',lower:'1',upper:'2',bits:40};
const od={op:'adaptive_polynomial_ode',variables:['t','y'],components:[[t(1,0,1)]],initial:['1'],start:'0',end:'1',tolerance:'1/1000000000',maxSteps:1024};
const su={op:'surface_samples',variables:['x','y'],terms:[t(1,2,0),t(1,0,2)],lower:['-1','-1'],upper:['1','1'],samples:9};
const ve={op:'vector_field_samples',variables:['x','y'],components:[[t(-1,0,1)],[t(1,1,0)]],lower:['-1','-1'],upper:['1','1'],samples:9};
const id={op:'polynomial_identity',variables:['x','y'],left:[t(2,1,0),t(3,1,0)],right:[t(5,1,0)]};
test('复数系统唯一、无解与自由变量',()=>{
 assert.deepEqual(calc(cx).particular,[c(1,0),c(1,0)]);
 assert.equal(calc({...cx,matrix:[[c(0,0),c(0,0)]],rhs:[c(1,0)]}).classification,'inconsistent');
 assert.equal(calc({...cx,matrix:[[c(1,1),c(1,0)]],rhs:[c(0,0)]}).classification,'infinite');
});
test('区间 Newton 包围与不确定性',()=>{
 for(let k=2;k<=32;k++){const r=calc({...nt,polynomial:'x^2-'+k,upper:String(k)});assert.equal(r.kind,'certified-polynomial-newton');const f=s=>{const [a,b='1']=s.split('/');return [BigInt(a),BigInt(b)]};const [a,b]=f(r.enclosure.lower),[c,d]=f(r.enclosure.upper);assert.ok(a*a<=BigInt(k)*b*b&&c*c>=BigInt(k)*d*d)}
 assert.equal(calc({...nt,lower:'-2',upper:'2'}).kind,'unresolved');
 assert.equal(calc({...nt,lower:'2',upper:'3'}).kind,'no-root-in-interval');
});
test('自适应 ODE 数值近似、精确网格与恒等式',()=>{
 for(let a=-3;a<=3;a++)for(let b=1;b<=3;b++){const r=calc({...od,components:[[t(a,0,1)]],initial:[String(b)]});assert.equal(r.kind,'approximate-adaptive-ode');assert.ok(Math.abs(r.final[0]-b*Math.exp(a))<1e-6)}
 assert.equal(calc(su).values[0][0],'2');assert.deepEqual(calc(ve).values[0][0],['1','-1']);
 assert.equal(calc(id).identical,true);assert.equal(calc({...id,right:[]}).identical,false);
});
test('六项新计算的统一任务路由',async()=>{
 const tasks=[cx,nt,od,su,ve,id].map(task=>({tool:'exact',task})),raw=JSON.stringify({tasks});
 assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 const r=await runUnifiedMath({config:{},prompt:'执行数学计算',exact:true,request:async()=>raw});assert.equal(r.records.length,6);assert.ok(r.records.every(v=>v.result));
});
