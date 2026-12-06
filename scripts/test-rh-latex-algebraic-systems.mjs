import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const run=task=>calculateExact(task).result;
const t=(coefficient,...powers)=>({coefficient:String(coefficient),powers});
const resultant=(left,right)=>({op:'polynomial_resultant',left,right});
const discr=polynomial=>({op:'polynomial_discriminant',polynomial});
const sys=generators=>({op:'zero_dimensional_system',variables:['x','y'],generators,bits:16});
test('1225个因式结式、484个二次判别式独立公式',()=>{
 let n=0;
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(let c=-2;c<=2;c++)for(let d=-2;d<=2;d++){
  const r=run(resultant([String(a*b),String(-a-b),'1'],[String(c*d),String(-c-d),'1']));
  assert.equal(r.resultant,String((a-c)*(a-d)*(b-c)*(b-d)));n++;
 }assert.equal(n,1225);
 n=0;for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++)for(let c of [-3,-1,1,3]){
  const r=run(discr([String(b),String(a),String(c)]));assert.equal(r.discriminant,String(a*a-4*b*c));n++;
 }assert.equal(n,484);
 assert.equal(run(resultant('2','3')).resultant,'1');
 assert.equal(run(discr('3*x+1')).discriminant,'1');
 assert.throws(()=>run(discr('1')));assert.throws(()=>run(resultant('0','x')));
});
test('零维形状位置、重复根、无理根与正维分类',()=>{
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
  const r=run(sys([[t(1,1,0),t(-1,0,1)],[t(1,0,2),t(-a-b,0,1),t(a*b,0,0)]]));
  assert.equal(r.kind,'exact-polynomial-system');assert.equal(r.quotientDimension,2);assert.equal(r.realSolutionCount,a===b?1:2);assert.equal(r.certificate.substitutionModuloEliminantVerified,true);
 }
 const irr=run(sys([[t(1,1,0),t(-1,0,1)],[t(1,0,2),t(-2,0,0)]]));assert.equal(irr.realSolutionCount,2);assert.ok(irr.solutions.every(s=>!s.parameterRoot.exact));
 const positive=run(sys([[t(1,1,0),t(-1,0,1)]]));assert.equal(positive.zeroDimensional,false);
 const unit=run(sys([[t(1,0,0)]]));assert.equal(unit.unitIdeal,true);assert.deepEqual(unit.solutions,[]);
 const nonshape=run(sys([[t(1,2,0),t(-1,0,0)],[t(1,0,2),t(-1,0,0)]]));assert.equal(nonshape.kind,'unresolved');assert.equal(nonshape.quotientDimension,4);
});
test('AI 路由及权限',async()=>{
 const tasks=[resultant('x-1','x+1'),discr('x^2-2'),sys([[t(1,1,0),t(-1,0,1)],[t(1,0,2),t(-1,0,0)]])].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('计算零维方程组'));assert.ok(!needsMathTools('不要计算，只排版判别式'));
 const r=await runUnifiedMath({config:{},prompt:'计算结式和零维方程组',exact:true,request:async()=>raw});assert.equal(r.records.length,3);
});
