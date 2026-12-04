import assert from 'node:assert/strict';
import {test} from 'node:test';
import {researchRows,expandResearchSheets} from '../cloudflare-rh/src/latex-ai-office-statistics.js';
// a and every a+i*u below are exactly representable binary64 values.
const a=2**39,u=2**-13;
const close=(got,want,relative=1e-12,absolute=0)=>assert.ok(Math.abs(got-want)<=Math.max(absolute,Math.abs(want)*relative),`${got} != ${want}`);
const metrics=(rows,task)=>Object.fromEntries(researchRows(rows,task).slice(1));
const summary=(values)=>researchRows([['x'],...values.map(x=>[x])],{kind:'summary',columns:[1]})[1];
const paired=[['x','y'],...[0,1,2,3].map(i=>[a+i*u,(i+1)*u])];
const groups=[['g','x'],['A',a],['A',a+u],['B',a+2*u],['B',a+3*u]];
test('高基值两点样本方差为精确差值平方的一半',()=>close(summary([a,a+u])[3],u*u/2));
test('方差与标准差不随可精确表示的平移改变',()=>{
 const x=summary([0,u,2*u,3*u]),y=summary([a,a+u,a+2*u,a+3*u]);
 for(const i of [3,4,10])close(y[i],x[i]);
});
test('负高基值方差同样稳定',()=>close(summary([-a,-a-u])[3],u*u/2));
test('近常量分组标准差保真',()=>{
 const r=researchRows(groups,{kind:'group',groups:[1],value:2,aggregation:'std'});
 close(r[1][2],u/Math.sqrt(2));close(r[2][2],u/Math.sqrt(2));
});
test('高基值 Pearson 相关系数与协方差',()=>{
 const r=metrics(paired,{kind:'correlation',x:1,y:2});close(r['Pearson r'],1);close(r['样本协方差'],5*u*u/3);
});
test('高基值线性 OLS 不产生虚假残差',()=>{
 const r=metrics(paired,{kind:'regression',x:1,y:2});close(r['OLS 斜率'],1);close(r['截距'],u-a,0,u/4);close(r['决定系数 R²'],1);close(r['残差平方和'],0,0,1e-28);
});
test('高基值 ANOVA 平方和及 F 与精确有理数结果一致',()=>{
 const r=metrics(groups,{kind:'anova-one-way',group:1,value:2});
 close(r['组内平方和'],u*u);close(r['组间平方和'],4*u*u);close(r['总平方和'],5*u*u);close(r['F 统计量'],8);close(r['效应量 η²'],.8);
});
test('组间与组内平移不改变 ANOVA',()=>{
 const task={kind:'anova-one-way',group:1,value:2},x=metrics(groups,task),y=metrics([groups[0],...groups.slice(1).map(([g,v])=>[g,v-a])],task);
 for(const k of ['组内平方和','组间平方和','总平方和','F 统计量','效应量 η²'])close(x[k],y[k]);
});
test('高基值多元 OLS 使用未舍入的中心化向量',()=>{
 const data=[['x','z','y'],...[ [0,0],[1,0],[0,1],[2,1],[1,2] ].map(([i,j])=>[a+i*u,a+j*u,(3+i-j)*u])];
 const r=metrics(data,{kind:'multiple-regression',predictors:[1,2],y:3});
 close(r['系数 · x'],1);close(r['系数 · z'],-1);close(r['决定系数 R²'],1);close(r['残差平方和'],0,0,1e-28);
});
test('混合符号分组求和保留可表示的小量',()=>{
 const r=researchRows([['g','x'],['A',a],['A',u/4],['A',-a]],{kind:'group',groups:[1],value:2,aggregation:'sum'});
 close(r[1][2],u/4);
});
test('常量样本方差保持零，常量回归拒绝',()=>{
 assert.equal(summary([a,a,a])[3],0);
 assert.throws(()=>metrics([['x','y'],[a,1],[a,2],[a,3]],{kind:'regression',x:1,y:2}),/常量/);
});
test('保留已有普通样本结果及输入校验',()=>{
 assert.equal(summary([1,2,3,4])[3],5/3);
 assert.throws(()=>summary([1,null]));
 assert.throws(()=>summary([1,Infinity]));
 const r=metrics([['x','y'],[1,3],[2,5],[3,7],[4,9]],{kind:'regression',x:1,y:2});
 assert.equal(r['OLS 斜率'],2);assert.equal(r['截距'],1);assert.equal(r['决定系数 R²'],1);
});
test('科研工作表扩展保留原数据及修正后的方差',()=>{
 const rows=[['x'],[a],[a+u]],spec={sheets:[{name:'Data',rows}],analyses:[{source:'Data',name:'Summary',task:{kind:'summary',columns:[1]}}]};
 const out=expandResearchSheets(spec);assert.equal(out[0].rows,rows);close(out[1].rows[1][3],u*u/2);
});
test('混合符号分组均值不被不精确的二次中心化污染',()=>{
 const r=researchRows([['g','x'],['A',a],['A',u/4],['A',-a]],{kind:'group',groups:[1],value:2,aggregation:'mean'});
 close(r[1][2],u/12);
});
test('普通单因素方差分析及近常量组的输入边界',()=>{
 const task={kind:'anova-one-way',group:1,value:2};
 const r=metrics([['g','x'],['A',1],['A',2],['B',3],['B',4]],task);
 close(r['F 统计量'],8);close(r['效应量 η²'],.8);
 assert.throws(()=>metrics([['g','x'],['A',1],['A',1],['B',2],['B',2]],task),/组内方差/);
});
test('多元 OLS 仍拒绝秩不足的共线设计',()=>{
 const data=[['x','z','y'],...[0,1,2,3,4].map(i=>[a+i*u,a+2*i*u,i*u])];
 assert.throws(()=>metrics(data,{kind:'multiple-regression',predictors:[1,2],y:3}),/秩不足|近共线/);
});
test('弱相关决定系数避免 1 减近一数的消减误差',()=>{
 const x=[-2,-8,-48,64,31,50,-77,-43,40,-7,-9,-66,60,20,-22,-36,-54,-58,44,3,-14,-52];
 const y=[39,-10,-56,14,38,-49,-78,-4,-1,46,-32,58,-61,13,32,2,65,-9,71,64,37,38];
 const data=[['x','y'],...x.map((v,i)=>[-a+v*u,y[i]*u])];
 close(metrics(data,{kind:'regression',x:1,y:2})['决定系数 R²'],478864/191598676875,1e-12);
});
