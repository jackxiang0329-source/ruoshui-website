import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseRationalText,parseMultivariateText} from '../cloudflare-rh/src/latex-math-input.js';
import {MATH_PRESETS,makeMathTask} from '../cloudflare-rh/src/latex-math-console.js';
import {executeMathWorkerMessage} from '../cloudflare-rh/src/latex-math-worker.js';
const t=(coefficient,...powers)=>({coefficient:String(coefficient),powers});
test('小数精确转为分数与公式展开',()=>{
 assert.equal(parseRationalText('-0.125'),'-1/8');assert.equal(parseRationalText('3/-6'),'-1/2');
 for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)for(let c=-2;c<=2;c++){const expected=[t(a*a,2,0),t(2*a*b,1,1),t(2*a*c,1,0),t(b*b,0,2),t(2*b*c,0,1),t(c*c,0,0)].filter(x=>x.coefficient!=='0');assert.deepEqual(parseMultivariateText(`(${a}x+${b}y+${c})^2`,['x','y']),expected)}
 assert.deepEqual(parseMultivariateText('2xy+3(x-y)=1',['x','y'],{equation:true}),[t(2,1,1),t(3,1,0),t(-3,0,1),t(-1,0,0)]);
 for(const s of ['x/y','sin(x)','x^13','x^(-1)','x=1','x^2^3','x+','(x','x;alert(1)','0^0','x/(x-x)'])assert.throws(()=>parseMultivariateText(s,['x','y']));
});
test('友好输入与真实本机数学任务联动',()=>{
 const p=op=>MATH_PRESETS.find(p=>p.task.op===op),run=(op,values)=>{const task=makeMathTask(p(op),values),r=executeMathWorkerMessage({id:1,task});assert.equal(r.ok,true,r.error);return r.value.result};
 const r=run('zero_dimensional_system',{variables:'x,y',generators:'x-y=0\nx^2=2',bits:'20'});assert.equal(r.realSolutionCount,2);
 assert.equal(run('determinant',{matrix:'1 2; 3 4'}),'-2');
 assert.equal(run('polynomial_identity',{variables:'x,y',left:'(x+y)^2',right:'x^2+2xy+y^2'}).identical,true);
 assert.equal(run('certified_elementary',{function:'sqrt',x:'0.25',digits:'20'}).enclosure.lower,'0.5000000000000000000000');
});
