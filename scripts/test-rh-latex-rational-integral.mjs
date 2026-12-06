import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const task=(kind,numerator,denominator,extra={})=>({op:'rational_function_'+kind,numerator,denominator,...extra});
const calc=(...args)=>calculateExact(task(...args)).result;
test('一次因子、重极点与原始定义域',()=>{
 const a=calc('partial_fractions','1','(x-1)*(x+2)');
 assert.deepEqual(a.decomposition.map(x=>x.numerators),[[['-1/3']],[['1/3']]]);
 const b=calc('integral','1','(x-1)^3');assert.equal(b.antiderivative.terms[0].kind,'rational');assert.deepEqual(b.antiderivative.terms[0].numerator,['-1/2']);assert.equal(b.antiderivative.terms[0].power,2);
 const c=calc('integral','x^2-1','x-1');assert.deepEqual(c.domain.excludedZerosOf,['-1','1']);assert.deepEqual(c.antiderivative.polynomial,['0','1','1/2']);assert.equal(c.certificate.derivativeReconstructionVerified,true);
});
test('二次因子积分基底与递推',()=>{
 const a=calc('integral','1','x^2+1');assert.equal(a.antiderivative.terms[0].kind,'quadratic-arctangent');assert.equal(a.antiderivative.terms[0].coefficient,'1');
 const b=calc('integral','1','(x^2+1)^2');assert.deepEqual(b.antiderivative.terms.map(t=>t.kind),['rational','quadratic-arctangent']);assert.deepEqual(b.antiderivative.terms[0].numerator,['0','1/2']);assert.equal(b.antiderivative.terms[1].coefficient,'1/2');
 const c=calc('integral','1','x^2-2');assert.equal(c.antiderivative.terms[0].kind,'quadratic-log-ratio');assert.equal(c.antiderivative.terms[0].delta,'-2');
 const d=calc('integral','2*x+2','x^2+2*x+3');assert.equal(d.antiderivative.terms[0].kind,'log-absolute');assert.equal(d.antiderivative.terms[0].coefficient,'1');
});
test('360组有理积分反向重构证书',()=>{
 let count=0;
 for(const p of ['x-1','x+2','x^2+1','x^2-2','x^2+2*x+3','x^2+2*x-3'])for(let power=1;power<=4;power++)for(let a=-2;a<=2;a++)for(let b=-1;b<=1;b++){
  const r=calc('integral',[String(a),String(b),'1'],'('+p+')^'+power);assert.equal(r.kind,'exact-rational-antiderivative');assert.equal(r.certificate.derivativeReconstructionVerified,true);count++;
 }assert.equal(count,360);
});
test('显式因子、自动分解边界、零分子及错误因子',()=>{
 const d='(x^2+1)*(x^2+2)';
 assert.equal(calc('integral','1',d).kind,'unresolved');
 const factors=[{polynomial:'x^2+1',power:1},{polynomial:'x^2+2',power:1}];
 const r=calc('integral','1',d,{factors});assert.equal(r.certificate.derivativeReconstructionVerified,true);assert.equal(r.decomposition.length,2);
 assert.equal(calc('integral','0','x-1').antiderivative.latex,'0+C');
 assert.throws(()=>calc('integral','1',d,{factors:[{polynomial:'x^2+1',power:2}]}));
 assert.throws(()=>calc('integral','1','0'));assert.throws(()=>calc('integral','1','x^16+1',{factors:[{polynomial:'x+1',power:17}]}));
});
test('统一规划与权限边界',async()=>{
 const tasks=[task('integral','1','x^2+1'),task('partial_fractions','1','x^2-1')].map(task=>({tool:'exact',task}));
 const raw=JSON.stringify({tasks});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);assert.throws(()=>parseUnifiedPlan(raw,{}));
 for(const {task} of tasks)assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 assert.ok(needsMathTools('求部分分式分解'));assert.ok(!needsMathTools('不要计算，只排版有理函数积分'));
 const r=await runUnifiedMath({config:{},prompt:'有理函数积分和部分分式',exact:true,request:async()=>raw});assert.equal(r.planning,'completed');assert.equal(r.records.length,2);assert.equal(r.records[0].result.certificate.derivativeReconstructionVerified,true);
});
