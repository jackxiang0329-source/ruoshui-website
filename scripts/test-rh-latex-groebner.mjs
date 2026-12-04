import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const t=(coefficient,...powers)=>({coefficient:String(coefficient),powers});
const run=task=>calculateExact(task).result;
const base={variables:['x','y'],order:'lex',generators:[[t(1,2,0),t(-1,0,1)],[t(1,1,0),t(-1,0,1)]]};
test('三种单项式序、147个点理想及成员和非成员',()=>{
 let count=0;
 for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(const order of ['lex','grlex','grevlex']){
  const generators=[[t(1,1,0),t(-a,0,0)],[t(1,0,1),t(-b,0,0)]],common={variables:['x','y'],generators,order};
  const g=run({op:'groebner_basis',...common});assert.equal(g.kind,'exact-groebner-basis');assert.equal(g.basis.length,2);assert.equal(g.certificate.generatorRepresentationsVerified,true);
  const yes=run({op:'ideal_membership',...common,target:[t(1,1,1),t(-a*b,0,0)]});assert.equal(yes.member,true);
  const no=run({op:'ideal_membership',...common,target:[t(1,1,1),t(1-a*b,0,0)]});assert.equal(no.member,false);assert.deepEqual(no.remainder.terms,[t(1,0,0)]);
  if(order==='lex'){const e=run({op:'polynomial_elimination',...common,eliminate:1});assert.equal(e.eliminationBasis.length,1);assert.deepEqual(e.remainingVariables,['y']);}
  count++;
 }assert.equal(count,147);
});
test('非线性消元、单位理想、零理想及有理系数',()=>{
 const r=run({op:'polynomial_elimination',...base,eliminate:1});assert.deepEqual(r.eliminationBasis[0].terms,[t(1,0,2),t(-1,0,1)]);
 assert.ok(r.certificate.sPolynomialsReduceToZero);
 const unit=run({op:'groebner_basis',...base,generators:[[t(1,1,0)],[t(1,1,0),t(-1,0,0)]]});assert.equal(unit.unitIdeal,true);
 const empty=run({op:'ideal_membership',...base,generators:[[]],target:[t(1,0,0)]});assert.equal(empty.member,false);assert.deepEqual(empty.basis,[]);
 const rational=run({op:'groebner_basis',...base,generators:[[t('1/2',1,0),t('-1/3',0,0)]]});assert.deepEqual(rational.basis[0].terms,[t(1,1,0),t('-2/3',0,0)]);
});
test('AI 规划和参数边界',async()=>{
 const tasks=[{op:'groebner_basis',...base},{op:'ideal_membership',...base,target:[t(1,0,2),t(-1,0,1)]},{op:'polynomial_elimination',...base,eliminate:1}].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('计算 Gröbner 基'));assert.ok(!needsMathTools('不要计算，只排版 Gröbner 基'));
 assert.throws(()=>run({op:'polynomial_elimination',...base,order:'grlex',eliminate:1}));
 const r=await runUnifiedMath({config:{},prompt:'计算 Gröbner 基和多项式消元',exact:true,request:async()=>raw});assert.equal(r.records.length,3);
});
