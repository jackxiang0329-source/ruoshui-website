import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const K={"op":"polynomial_krawczyk","variables":["x","y"],"generators":[[{"coefficient":"1","powers":[2,0]},{"coefficient":"-2","powers":[0,0]}],[{"coefficient":"1","powers":[0,1]},{"coefficient":"-1","powers":[1,0]}]],"lower":["7/5","7/5"],"upper":["3/2","3/2"]},P={"op":"poisson_2d_grid","variables":["x","y"],"terms":[{"coefficient":"2","powers":[0,0]}],"lower":["0","0"],"upper":["1","1"],"nx":5,"ny":5,"diffusion":"1","boundaryValue":"0"},t=(coefficient,...powers)=>({coefficient:String(coefficient),powers}),calc=t=>calculateExact(t).result;
test('Krawczyk 精确线性退化情形与非线性唯一根',()=>{
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){const r=calc({...K,generators:[[t(1,1,0),t(-a,0,0)],[t(1,0,1),t(-b,0,0)]],lower:[String(a-1),String(b-1)],upper:[String(a+1),String(b+1)]});assert.equal(r.certificate.existence,true);assert.deepEqual(r.enclosure,[[String(a),String(a)],[String(b),String(b)]]);}
 assert.equal(calc(K).certificate.uniqueness,true);
 assert.equal(calc({...K,lower:['-2','-2'],upper:['2','2']}).kind,'unresolved');
});
test('二维五点差分精确残差与中心节点',()=>{
 for(const nx of [3,4,5,6,7])for(const ny of [3,4,5])for(const diffusion of ['1','2'])assert.equal(calc({...P,nx,ny,diffusion}).certificate.discreteResidualZero,true);
 assert.equal(calc({...P,nx:3,ny:3}).values[1][1],'1/8');
 assert.throws(()=>calc({...P,nx:8}));
});
test('多元系统权限及调度',async()=>{
 const tasks=[K,P].map(task=>({tool:'exact',task})),raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));const r=await runUnifiedMath({config:{},prompt:'求多元严格根与二维Poisson',exact:true,request:async()=>raw});assert.equal(r.records.length,2);
});
