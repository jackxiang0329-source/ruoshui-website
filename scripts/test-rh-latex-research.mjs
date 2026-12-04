import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {parseResearchCSV,computeResearch,balanceReaction} from '../cloudflare-rh/src/latex-research-engine.js';
import {RESEARCH_PRESETS,makeResearchTask,researchSummary,buildResearchPlot,createResearchRecord} from '../cloudflare-rh/src/latex-research-console.js';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
const csv="time,x,y,group\n1,1,2.2,A\n2,2,4.1,A\n3,3,5.8,A\n4,4,8.2,B\n5,5,10.1,B\n6,6,11.9,B",base={csv,delimiter:','},near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('科研目录13项真实计算，CSV引号、缺失值及边界',()=>{
 assert.equal(RESEARCH_PRESETS.length,13);
 for(const p of RESEARCH_PRESETS){const fields=Object.fromEntries(Object.entries(p.params).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):String(v)])),task=makeResearchTask(p,fields,csv,','),r=executeResearchWorkerMessage({id:1,task});assert.equal(r.ok,true,p.title+': '+r.error);assert.ok(r.result.scope);assert.ok(Array.isArray(researchSummary(r.result)))}
 assert.deepEqual(parseResearchCSV('a,b\r\n"hello, world","a""b"\r\n').rows,[['hello, world','a"b']]);
 for(const s of ['a,a\n1,2','a,b\n1','a,b\n"unclosed,1','a,b\n"x"y,2'])assert.throws(()=>parseResearchCSV(s));
 const r=computeResearch({op:'describe',csv:'a,b\n1,2\n,3\n4,',delimiter:',',columns:['a','b']});assert.equal(r.columns[0].missing,1);near(r.columns[1].mean,2.5);
});
test('40组回归、经典统计检验及PCA独立数值对照',()=>{
 for(let i=1;i<=40;i++){const d=Array.from({length:8},(_,j)=>`${j+1},${i*(j+1)+2+(j%2===0?1:-1)}`).join('\n'),r=computeResearch({op:'regression',csv:'x,y\n'+d,delimiter:',',response:'y',predictors:['x'],alpha:.05});near(r.coefficients[1].estimate,i-4/42);assert.ok(r.residualOrthogonality<1e-8)}
 const c=computeResearch({op:'chi_square',table:[[10,20],[20,10]]});near(c.statistic,20/3);near(c.pValue,.009823274507519247,1e-12);
 const t=computeResearch({op:'ttest',csv:'a,b\n2,1\n4,2\n6,3\n8,4\n10,5',delimiter:',',left:'a',right:'b',method:'paired',alpha:.05});near(t.t,3*Math.sqrt(2));near(t.pValue,.0132355995636827,1e-10);
 const a=computeResearch({op:'anova',csv:'g,v\nA,1\nA,2\nA,3\nB,4\nB,5\nB,6',delimiter:',',group:'g',response:'v'});near(a.f,13.5);near(a.pValue,.0213116411287567,1e-10);
 const p=computeResearch({op:'pca',csv:'x,y\n1,2\n2,4\n3,6\n4,8',delimiter:',',columns:['x','y'],standardize:true});near(p.explainedVariance[0],1);assert.equal(buildResearchPlot(p).points.length,4);
 assert.throws(()=>computeResearch({op:'regression',csv:'x,z,y\n1,2,3\n2,4,6\n3,6,9\n4,8,12',delimiter:',',response:'y',predictors:['x','z'],alpha:.05}));
});
test('固定种子、时间序列、物理测量、生物及化学',()=>{
 const b={op:'bootstrap_mean',...base,column:'x',replicates:200,seed:123,alpha:.05};assert.deepEqual(computeResearch(b),computeResearch(b));
 near(computeResearch({op:'time_series',...base,column:'x',window:2,maxLag:2}).movingAverage[5],5.5);
 near(computeResearch({op:'measurement_uncertainty',values:[1,2],standardUncertainties:[3,4],sensitivities:[1,1],correlation:[[1,0],[0,1]],coverageFactor:2}).expandedUncertainty,10);
 assert.equal(computeResearch({op:'dna_sequence',sequence:'ATGGCC TAA',frame:0}).protein,'MA*');
 near(computeResearch({op:'unit_conversion',value:32,from:'F',to:'C'}).result,0,1e-10);
 for(const [equation,expected] of [['H2 + O2 -> H2O','2,1,2'],['Fe + O2 -> Fe2O3','4,3,2'],['C2H6 + O2 -> CO2 + H2O','2,7,4,6'],['Ca(OH)2 + HCl -> CaCl2 + H2O','1,2,1,2']])assert.equal(balanceReaction({op:'balance_reaction',equation}).coefficients.join(','),expected);
 assert.equal(balanceReaction({op:'balance_reaction',equation:'C + O2 -> CO + CO2'}).kind,'unresolved');
});
test('科研任务拒绝任意操作、导出输入结果指纹',async()=>{
 for(const task of [{op:'exec'},{op:'unit_conversion',value:1,from:'kg',to:'s'},{op:'dna_sequence',sequence:'XYZ',frame:0},{op:'describe',...base,columns:['unknown']},{op:'balance_reaction',equation:'H2 + O2 -> H2O',extra:1}])assert.equal(executeResearchWorkerMessage({id:1,task}).ok,false);
 const task={op:'unit_conversion',value:1,from:'atm',to:'kPa'},result=computeResearch(task),digest=async s=>createHash('sha256').update(s).digest('hex'),record=await createResearchRecord(task,result,{digest,now:()=> '2026-01-01T00:00:00.000Z'});
 assert.equal(record.inputSha256,await digest(JSON.stringify(task)));assert.equal(record.resultSha256,await digest(JSON.stringify(result)));assert.deepEqual(record.input,task);
});
