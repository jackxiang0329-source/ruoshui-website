import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {parseResearchCSV,computeResearch,balanceReaction} from '../cloudflare-rh/src/latex-research-engine.js';
import {RESEARCH_PRESETS,makeResearchTask,researchSummary,buildResearchPlot,createResearchRecord,verifyResearchRecord} from '../cloudflare-rh/src/latex-research-console.js';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
const csv="time,x,y,group,binary,event\n1,1,2.2,A,0,1\n2,2,4.1,A,1,0\n3,3,5.8,A,0,1\n4,4,8.2,B,1,1\n5,5,10.1,B,1,0\n6,6,11.9,B,0,1",base={csv,delimiter:','},near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('科研目录31项真实计算，CSV引号、缺失值及边界',()=>{
 assert.equal(RESEARCH_PRESETS.length,31);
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

import {computeResearchExtended} from '../cloudflare-rh/src/latex-research-extended.js';
test('扩展科研工具：清洗、FDR、聚类、回归、生存、频谱及实验积分',()=>{
 const calc=t=>computeResearchExtended(t,parseResearchCSV),clean=calc({op:'data_clean',csv:'a,b\n1,2\n1,2\n,\n3,4',delimiter:',',columns:['a','b'],dropMissing:true,dropDuplicates:true});
 assert.equal(clean.remainingRows,2);assert.equal(clean.missingRemoved,1);assert.equal(clean.duplicatesRemoved,1);
 const a=calc({op:'multiple_testing',pValues:[.01,.04,.03,.002],method:'bh',alpha:.05});[.02,.04,.04,.008].forEach((v,i)=>near(a.tests[i].adjustedP,v));
 const h=calc({op:'exploratory_plot',...base,columns:['x'],method:'histogram',bins:3});assert.equal(h.intervals.reduce((s,r)=>s+r[2],0),6);assert.equal(buildResearchPlot(h).kind,'bar');
 for(let k=2;k<=6;k++){const csv='x,y\n'+Array.from({length:k*3},(_,i)=>`${Math.floor(i/3)*20+i%3},${Math.floor(i/3)*20}`).join('\n');const r=calc({op:'kmeans',csv,delimiter:',',columns:['x','y'],clusters:k,standardize:false,maxIterations:30});assert.ok(r.converged&&r.sizes.every(v=>v===3))}
 const log=calc({op:'logistic_regression',csv:'x,y\n-2,0\n-1,0\n-1,1\n0,0\n0,1\n1,0\n1,1\n2,1',delimiter:',',response:'y',predictors:['x'],maxIterations:80});near(log.coefficients[0].estimate,0,1e-8);assert.ok(log.coefficients[1].estimate>0);assert.ok(researchSummary(log).length>0);
 assert.equal(calc({op:'logistic_regression',csv:'x,y\n-3,0\n-2,0\n-1,0\n1,1\n2,1\n3,1',delimiter:',',response:'y',predictors:['x'],maxIterations:100}).kind,'unresolved');
 const km=calc({op:'kaplan_meier',csv:'time,event\n1,1\n2,0\n3,1\n4,1',delimiter:',',time:'time',event:'event'});near(km.table[2].survival,.375);assert.equal(km.medianSurvival,3);
 for(const n of [16,32,64])for(const k of [1,3,5]){const csv='v\n'+Array.from({length:n},(_,j)=>String(2*Math.cos(2*Math.PI*k*j/n))).join('\n'),r=calc({op:'signal_spectrum',csv,delimiter:',',column:'v',sampleRate:n,removeMean:true});near(r.peakFrequency,k);near(r.peakAmplitude,2)}
 near(calc({op:'experimental_integral',csv:'x,y\n0,0\n1,2\n2,4',delimiter:',',x:'x',y:'y'}).integral,4);
 for(let i=1;i<=20;i++)near(calc({op:'solution_dilution',stockConcentration:100,targetConcentration:i,finalVolume:200}).stockVolume,2*i);
 for(const [a,b,score] of [['ACGT','ACGT',8],['ACGT','AGT',4],['A','T',-1],['A','AA',0],['NN','NN',-2]])assert.equal(calc({op:'sequence_alignment',sequenceA:a,sequenceB:b,match:2,mismatch:-1,gap:-2}).score,score);
});
test('研究记录校验与篡改拒绝',async()=>{
 const task={op:'unit_conversion',value:1,from:'atm',to:'kPa'},result=computeResearch(task),digest=async s=>createHash('sha256').update(s).digest('hex'),record=await createResearchRecord(task,result,{digest});
 assert.deepEqual((await verifyResearchRecord(record,{digest})).task,task);
 await assert.rejects(verifyResearchRecord({...record,input:{...task,value:2}},{digest}),/指纹/);
 await assert.rejects(verifyResearchRecord({...record,result:{...result,result:0}},{digest}),/指纹/);
});

import {computeResearchDesign} from '../cloudflare-rh/src/latex-research-design.js';
test('科研设计、效应量、Meta、模拟和文献审计',()=>{
 const calc=computeResearchDesign;for(const d of [.2,.5,.8,1])for(const power of [.8,.9]){const r=calc({op:'sample_size',standardizedEffect:d,alpha:.05,power,allocationRatio:1});assert.equal(r.nGroup1,r.nGroup2);assert.ok(r.approximatePower>=power-1e-7);if(d===.5&&power===.8)assert.equal(r.nGroup1,63)}
 for(let seed=1;seed<=20;seed++){const t={op:'randomized_blocks',blocks:[['a','b','c','d'],['e','f','g','h']],groups:['A','B'],seed},r=calc(t);assert.ok(r.counts.every(v=>v.n===4));assert.deepEqual(r,calc(t))}
 for(let n=1;n<=7;n++){const r=calc({op:'factorial_design',factors:Array.from({length:n},(_,i)=>'F'+i),replicates:2,seed:5});assert.equal(r.n,2**n*2);assert.ok(r.certificate.mainEffectColumnsOrthogonal)}
 const d=calc({op:'effect_size',groupA:[2,3,4],groupB:[1,2,3]});near(d.cohensD,1);near(d.hedgesG,.8);
 for(const model of ['fixed','random-dl']){const r=calc({op:'meta_analysis',studies:[{name:'A',effect:1,se:1},{name:'B',effect:3,se:1}],model,alpha:.05});near(r.estimate,2);near(r.Q,2);near(r.tauSquared,1);near(r.I2,.5);assert.equal(buildResearchPlot(r).kind,'forest')}
 for(const operation of ['sum','difference','product']){const r=calc({op:'monte_carlo',meanA:2,sdA:1,meanB:3,sdB:2,operation,samples:20000,seed:127});assert.ok(Math.abs(r.mean-r.theoreticalMean)<5*r.monteCarloSE);assert.ok(Math.abs(r.sd-r.theoreticalSD)<.15)}
 const bib=calc({op:'bibliography_audit',records:[{title:'Test',authors:'A',year:2020,doi:'https://doi.org/10.1234/ABC'},{title:'Test',authors:'A',year:2020,doi:'doi:10.1234/abc'},{title:'Missing'}]});assert.equal(bib.duplicateGroups,2);assert.equal(bib.recordsWithIssues,1);
 const scr=calc({op:'systematic_screening',records:[{id:'1',decision:'include'},{id:'2',decision:'exclude',reason:'Other topic'},{id:'3',decision:'exclude'},{id:'3',decision:'pending'}]});assert.equal(scr.n,3);assert.equal(scr.issueCount,2);assert.equal(scr.counts.exclude,2);
});
