import assert from 'node:assert/strict';
import {test} from 'node:test';
import {researchRows} from '../cloudflare-rh/src/latex-ai-office-statistics.js';
const summary=xs=>researchRows([['x'],...xs.map(x=>[x])],{kind:'summary',columns:[1]})[1];
const metrics=(rows,task)=>Object.fromEntries(researchRows(rows,task).slice(1));
const near=(v,w,tol=1e-12)=>assert.ok(Number.isFinite(v)&&Math.abs(v-w)<=Math.abs(w)*tol,`${v} != ${w}`);
const group=(xs,aggregation)=>researchRows([['g','x'],...xs.map(x=>['A',x])],{kind:'group',groups:[1],value:2,aggregation})[1][2];
const small=2**-600,normal=2**-500;
test('非恒定极小样本不能产生虚假零方差',()=>assert.throws(()=>summary([small,2*small]),/浮点表示范围/));
test('非恒定样本的次正规方差不能被默认为可靠结果',()=>assert.throws(()=>summary([2**-530,2**-529]),/浮点表示范围/));
test('极小但方差处于正常范围的样本仍可计算',()=>near(summary([normal,2*normal])[3],normal*normal/2));
test('极小常量的精确零方差合法',()=>assert.equal(summary([small,small])[3],0));
test('分组标准差不能接受下溢方差',()=>assert.throws(()=>group([small,2*small],'std'),/浮点表示范围/));
test('不依赖平方和的分组操作仍可处理极小样本',()=>{
 assert.equal(group([small,2*small],'count'),2);assert.equal(group([small,2*small],'sum'),3*small);
 assert.equal(group([small,2*small],'mean'),1.5*small);assert.equal(group([small,2*small],'min'),small);assert.equal(group([small,2*small],'max'),2*small);
});
test('回归因变量方差下溢须明确拒绝',()=>assert.throws(()=>metrics([['x','y'],[1,small],[2,2*small],[3,3*small]],{kind:'regression',x:1,y:2}),/浮点表示范围/));
test('次正规因变量方差不得被回归接受',()=>assert.throws(()=>metrics([['x','y'],[1,2**-530],[2,2**-529],[3,3*2**-530]],{kind:'regression',x:1,y:2}),/浮点表示范围/));
test('ANOVA 组内方差下溢须明确拒绝',()=>assert.throws(()=>metrics([['g','y'],['A',small],['A',2*small],['B',1],['B',2]],{kind:'anova-one-way',group:1,value:2}),/浮点表示范围/));
const x=[-1,1,-1,1,-1,1,-1,1],z=[-1,-1,1,1,-1,-1,1,1],noise=[-1,-1,-1,-1,1,1,1,1],e=2**-30;
const multi=(y)=>metrics([['x','z','y'],...x.map((v,i)=>[v,z[i],y[i]])],{kind:'multiple-regression',predictors:[1,2],y:3});
test('弱多元相关保留非零决定系数',()=>{
 const r=multi(noise.map((v,i)=>v+e*x[i]+2*e*z[i]));
 near(r['决定系数 R²'],5*e*e/(1+5*e*e),1e-7);
 near(r['系数 · x'],e,1e-7);near(r['系数 · z'],2*e,1e-7);
});
test('正交无关因变量的决定系数保持近零',()=>assert.ok(multi(noise)['决定系数 R²']<1e-28));
test('完美多元回归及调整决定系数保持一',()=>{
 const r=multi(x.map((v,i)=>3+2*v-4*z[i]));near(r['决定系数 R²'],1);near(r['调整 R²'],1);
});
test('非完美多元回归调整决定系数与数学定义一致',()=>{
 const r=multi(noise.map((v,i)=>v+x[i]+2*z[i]));near(r['决定系数 R²'],5/6);near(r['调整 R²'],1-(1-5/6)*7/5);
});
