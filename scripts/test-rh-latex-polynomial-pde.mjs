import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result;
const heat=(initial,diffusivity='1')=>({op:'polynomial_heat_equation',initial,diffusivity});
const wave=(initial,velocity,speed='1')=>({op:'polynomial_wave_equation',initial,velocity,speed});
const fem=(forcing,diffusion,nodes,leftValue='0',rightValue='0')=>({op:'poisson_1d_fem',forcing,diffusion,nodes,leftValue,rightValue});
test('热方程与波方程的多项式恒等式',()=>{
 for(let k=0;k<=16;k++)for(const a of ['1/2','1','2'])assert.equal(calc(heat('x^'+k,a)).certificate.pdeIdentityVerified,true);
 for(let k=0;k<=12;k++)for(let j=0;j<=8;j++)for(const a of ['1','2'])assert.equal(calc(wave('x^'+k,'x^'+j,a)).certificate.initialConditionsVerified,true);
 assert.deepEqual(calc(heat('x^2')).coefficientsByTimePower,[['0','0','1'],['2']]);
 assert.deepEqual(calc(wave('x^2','0')).coefficientsByTimePower,[['0','0','1'],['0'],['1']]);
});
test('Poisson 刚度装配及精确节点等价性',()=>{
 for(let k=0;k<=6;k++)for(const a of ['1/2','1','2'])for(const nodes of [['0','1'],['0','1/3','1'],['-1','-1/2','0','1/2','1'],['0','1/7','1/4','4/5','1']]){
 const r=calc(fem('x^'+k,a,nodes,'1/3','-1/2'));assert.equal(r.certificate.nodalEquivalenceVerified,true);assert.equal(r.certificate.interiorResidualZero,true);
 }
 const r=calc(fem('2','1',['0','1/2','1']));assert.deepEqual(r.nodalValues,['0','1/4','0']);assert.deepEqual(r.continuumPolynomial,['0','1','-1']);
 for(const t of [heat('x^2','0'),wave('x','0','-1'),fem('1','1',['0','0']),fem('1','0',['0','1'])])assert.throws(()=>calc(t));
});
test('PDE 工具规划与授权',async()=>{
 const tasks=[heat('x^2'),wave('x^2','0'),fem('2','1',['0','1/2','1'])].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('求解热方程与有限元'));assert.ok(!needsMathTools('不要计算，只排版热方程'));
 const r=await runUnifiedMath({config:{},prompt:'计算热方程与有限元',exact:true,request:async()=>raw});assert.equal(r.records.length,3);
});
