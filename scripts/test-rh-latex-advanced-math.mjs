import assert from 'node:assert/strict';
import {test} from 'node:test';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath} from '../cloudflare-rh/src/latex-ai-tools.js';
const calc=t=>calculateExact(t).result;
const term=(coefficient,...powers)=>({coefficient:String(coefficient),powers});
test('Gamma、Beta 和 Zeta 精确及严格区间计算',()=>{
 let f=1n;for(let k=1;k<=32;k++){assert.equal(calc({op:'special_gamma',x:String(k)}).coefficient,String(f));f*=BigInt(k)}
 assert.equal(calc({op:'special_gamma',x:'-1/2'}).coefficient,'-2');assert.equal(calc({op:'special_gamma',x:'0'}).kind,'gamma-pole');
 assert.equal(calc({op:'special_beta',a:'1/2',b:'1/2'}).piHalfPower,2);
 for(const s of [2,3,4,5,10,32])for(const digits of [10,50,100])assert.equal(calc({op:'certified_zeta',s,digits}).certificate.targetWidthReached,true);
});
test('有限域二次不可约判定与逆元',()=>{
 for(const prime of ['2','3','5','7','11'])for(let a=0;a<Number(prime);a++)for(let b=0;b<Number(prime);b++){
 const r=calc({op:'finite_field_irreducible',prime,modulus:[String(a),String(b),'1']});assert.equal(r.irreducible,Array.from({length:Number(prime)},(_,x)=>(x*x+b*x+a)%Number(prime)).every(x=>x!==0));
 }
 for(const prime of ['3','5','7','11'])for(let a=1;a<Number(prime);a++)assert.equal(Number(calc({op:'finite_field_inverse',prime,polynomial:[String(a)],modulus:['1','0','1']}).inverse[0])*a%Number(prime),1);
 assert.deepEqual(calc({op:'finite_field_gcd',prime:'5',left:['4','0','1'],right:['4','1']}).gcd,['4','1']);
 assert.deepEqual(calc({op:'finite_field_power',prime:'2',polynomial:['0','1'],modulus:['1','1','1'],exponent:'3'}).value,['1']);
 assert.throws(()=>calc({op:'finite_field_irreducible',prime:'9',modulus:['1','1','1']}));
});
test('严格单调求根与非线性 ODE 形式系数',()=>{
 for(const [fn,target,lower,upper] of [['exp','2','0','1'],['ln','1','2','3'],['atan','1/2','0','1'],['sqrt','3','0','10']])assert.equal(calc({op:'certified_monotone_root',function:fn,target,lower,upper,digits:20}).certificate.targetReached,true);
 assert.equal(calc({op:'certified_monotone_root',function:'sqrt',target:'3',lower:'0',upper:'1',digits:20}).kind,'no-root-in-interval');
 for(let a=-4;a<=4;a++)for(let initial=-2;initial<=2;initial++){const r=calc({op:'polynomial_ode_taylor',variables:['t','y'],components:[[term(a,0,1)]],initial:[String(initial)],initialTime:'0',order:10});assert.equal(r.coefficients[0][1],String(a*initial));assert.equal(r.certificate.residualThroughOrder,9)}
 assert.ok(calc({op:'polynomial_ode_taylor',variables:['t','y'],components:[[term(1,0,2)]],initial:['1'],initialTime:'0',order:12}).coefficients[0].every(x=>x==='1'));
});
test('九个高级接口的统一规划及权限',async()=>{
 const tasks=[{op:'special_gamma',x:'1/2'},{op:'special_beta',a:'1/2',b:'1/2'},{op:'certified_zeta',s:3,digits:20},{op:'finite_field_gcd',prime:'5',left:['4','1'],right:['4','0','1']},{op:'finite_field_inverse',prime:'2',polynomial:['0','1'],modulus:['1','1','1']},{op:'finite_field_power',prime:'2',polynomial:['0','1'],modulus:['1','1','1'],exponent:'3'},{op:'finite_field_irreducible',prime:'2',modulus:['1','1','1']},{op:'certified_monotone_root',function:'exp',target:'2',lower:'0',upper:'1',digits:10},{op:'polynomial_ode_taylor',variables:['t','y'],components:[[term(1,0,2)]],initial:['1'],initialTime:'0',order:6}].map(task=>({tool:'exact',task}));
 for(const row of tasks){const raw=JSON.stringify({tasks:[row]});assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),[row]);assert.throws(()=>parseUnifiedPlan(raw,{}));assert.ok(EXACT_PLAN_PROMPT.includes(row.task.op));const r=await runUnifiedMath({config:{},prompt:'计算高级数学',exact:true,request:async()=>raw});assert.equal(r.records.length,1);assert.ok(r.records[0].result);}
 assert.ok(needsMathTools('计算有限域不可约判定'));assert.ok(!needsMathTools('不要计算，只排版有限域'));
});
