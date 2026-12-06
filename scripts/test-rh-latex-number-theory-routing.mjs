import assert from 'node:assert/strict';
import {calculateExact,EXACT_PLAN_PROMPT} from '../cloudflare-rh/src/latex-ai-exact.js';
import {NUMBER_THEORY_FIELDS} from '../cloudflare-rh/src/latex-ai-number-theory.js';
import {parseUnifiedPlan,needsMathTools,runUnifiedMath,unifiedPlanPrompt} from '../cloudflare-rh/src/latex-ai-tools.js';
const row=(op,params)=>({tool:'exact',task:{op,...params}});
const tasks=[
 row('integer_gcd',{a:'240',b:'46'}),
 row('modular_inverse',{a:'3',modulus:'11'}),
 row('modular_power',{base:'3',exponent:'-2',modulus:'11'}),
 row('linear_congruence',{a:'6',b:'8',modulus:'14'}),
 row('chinese_remainder',{congruences:[{remainder:'4',modulus:'6'},{remainder:'6',modulus:'8'}]}),
 row('integer_factorization',{n:'360'})
];
const raw=JSON.stringify({tasks});
assert.deepEqual(parseUnifiedPlan(raw,{exact:true}),tasks);
assert.throws(()=>parseUnifiedPlan(raw,{}));
for(const {task} of tasks){
 assert.ok(EXACT_PLAN_PROMPT.includes(task.op));
 const {op,...params}=task;
 const missing={...params};delete missing[NUMBER_THEORY_FIELDS[op][0]];
 assert.throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[row(op,missing)]}),{exact:true}));
 assert.throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[row(op,{...params,code:'forbidden'})]}),{exact:true}));
 assert.throws(()=>calculateExact({...task,code:'forbidden'}));
}
for(const prompt of ['求最大公约数','计算模逆元','解线性同余','用中国剩余定理求解','素因数分解','欧拉函数','prime factorization','modular exponentiation','CRT'])assert.equal(needsMathTools(prompt),true,prompt);
assert.equal(needsMathTools('不要计算，只保留原文：求最大公约数'),false);
assert.ok(unifiedPlanPrompt({exact:true}).includes('chinese_remainder'));
let calls=0;
const report=await runUnifiedMath({config:{},prompt:'求最大公约数及模幂等数论运算',exact:true,request:async({messages})=>{
 calls++;assert.ok(messages[0].content.includes('integer_factorization'));return raw;
}});
assert.equal(calls,1);assert.equal(report.planning,'completed');assert.equal(report.records.length,6);
assert.equal(report.records[0].result.gcd,'2');
assert.equal(report.records[1].result.inverse,'4');
assert.equal(report.records[2].result.residue,'5');
assert.equal(report.records[3].result.representative,'6');
assert.equal(report.records[4].result.representative,'22');
assert.equal(report.records[5].result.totient,'96');
assert.ok(report.records.every(r=>r.tool==='exact'&&r.engine==='RHMath 本机精确数论 v1'));
const invalid=await runUnifiedMath({config:{},prompt:'求模幂与模逆元',exact:true,request:async()=>JSON.stringify({tasks:[row('modular_power',{base:'6',exponent:'-1',modulus:'15'}),tasks[1]]})});
assert.equal(invalid.records[0].status,'failed');assert.equal(Object.hasOwn(invalid.records[0],'result'),false);
assert.equal(invalid.records[1].result.inverse,'4');
console.log('RHMath number theory routing: six operations; allowlist, intent, one-request dispatch and failure isolation passed.');
