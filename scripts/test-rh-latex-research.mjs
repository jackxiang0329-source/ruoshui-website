import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {parseResearchCSV,computeResearch,balanceReaction} from '../cloudflare-rh/src/latex-research-engine.js';
import {RESEARCH_PRESETS,makeResearchTask,researchSummary,buildResearchPlot,createResearchRecord,verifyResearchRecord} from '../cloudflare-rh/src/latex-research-console.js';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
const csv="time,x,y,group,binary,event,sample,before,after,followup,item1,item2,item3,methodA,methodB,score,condition,targetCt,referenceCt,factorA,factorB,response\n1,1,2.2,A,0,1,S1,3,4,5,1,2,3,2.1,2.2,.1,control,25,20,A,X,1\n2,2,4.1,A,1,0,S2,4,5,6,2,3,4,3.9,4.1,.8,control,26,20,A,X,2\n3,3,5.8,A,0,1,S3,5,6,7,3,4,5,5.7,5.8,.2,control,27,20,A,Y,4\n4,4,8.2,B,1,1,S4,4,3,2,4,5,6,8.0,8.2,.9,treatment,22,20,A,Y,5\n5,5,10.1,B,1,0,S5,5,4,3,5,6,7,10,10.1,.7,treatment,23,20,B,X,6\n6,6,11.9,B,0,1,S6,6,5,4,6,7,8,11.8,11.9,.6,treatment,24,20,B,X,7\n7,7,14.1,B,1,1,S7,7,6,5,7,8,9,14,14.1,.95,treatment,24.5,20,B,Y,9\n8,8,16.2,B,0,1,S8,8,7,6,8,9,10,16,16.2,.3,control,28,20,B,Y,10",base={csv,delimiter:','},near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('科研目录53项真实计算，CSV引号、缺失值及边界',()=>{
 assert.equal(RESEARCH_PRESETS.length,53);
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
 const h=calc({op:'exploratory_plot',...base,columns:['x'],method:'histogram',bins:3});assert.equal(h.intervals.reduce((s,r)=>s+r[2],0),parseResearchCSV(base.csv,base.delimiter).rows.length);assert.equal(buildResearchPlot(h).kind,'bar');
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

import {computeResearchStatistics} from '../cloudflare-rh/src/latex-research-statistics.js';
test('扩展统计学、数据质量、模型评估、贝叶斯、化学与qPCR',()=>{
 const calc=t=>computeResearchStatistics(t,parseResearchCSV);
 const data="time,x,y,group,binary,event,sample,before,after,followup,item1,item2,item3,methodA,methodB,score,condition,targetCt,referenceCt,factorA,factorB,response\n1,1,2.2,A,0,1,S1,3,4,5,1,2,3,2.1,2.2,.1,control,25,20,A,X,1\n2,2,4.1,A,1,0,S2,4,5,6,2,3,4,3.9,4.1,.8,control,26,20,A,X,2\n3,3,5.8,A,0,1,S3,5,6,7,3,4,5,5.7,5.8,.2,control,27,20,A,Y,4\n4,4,8.2,B,1,1,S4,4,3,2,4,5,6,8.0,8.2,.9,treatment,22,20,A,Y,5\n5,5,10.1,B,1,0,S5,5,4,3,5,6,7,10,10.1,.7,treatment,23,20,B,X,6\n6,6,11.9,B,0,1,S6,6,5,4,6,7,8,11.8,11.9,.6,treatment,24,20,B,X,7\n7,7,14.1,B,1,1,S7,7,6,5,7,8,9,14,14.1,.95,treatment,24.5,20,B,Y,9\n8,8,16.2,B,0,1,S8,8,7,6,8,9,10,16,16.2,.3,control,28,20,B,Y,10";
 const missing=calc({op:'missingness_audit',csv:'a,b\n1,\n,2\n3,4',delimiter:','});assert.equal(missing.completeCases,1);assert.equal(missing.columns[0].missing,1);
 const outlier=calc({op:'outlier_screen',csv:'x\n1\n2\n2\n3\n100',delimiter:',',column:'x',method:'iqr',threshold:1.5});assert.equal(outlier.flaggedCount,1);assert.equal(outlier.flagged[0].value,100);
 const imputed=calc({op:'impute_numeric',csv:'x,y\n1,a\n,b\n3,c',delimiter:',',column:'x',method:'median',constant:0});assert.equal(imputed.imputed,1);assert.equal(imputed.value,2);
 const norm=calc({op:'normalize_columns',csv:'x,y\n1,2\n2,4\n3,6',delimiter:',',columns:['x'],method:'zscore'});near(norm.rows.reduce((s,r)=>s+Number(r[0]),0),0);assert.throws(()=>calc({op:'normalize_columns',csv:'x\n2\n2\n2',delimiter:',',columns:['x'],method:'zscore'}));
 const mw=calc({op:'nonparametric_test',csv:'a,b\n1,5\n2,6\n3,7\n4,8\n5,9',delimiter:',',left:'a',right:'b',method:'mann_whitney',alpha:.05});near(mw.statistic,.5);assert.ok(mw.pValue>0&&mw.pValue<=1);
 const wx=calc({op:'nonparametric_test',csv:'a,b\n2,1\n4,2\n6,3\n8,4',delimiter:',',left:'a',right:'b',method:'wilcoxon',alpha:.05});assert.ok(wx.statistic>=0&&wx.pValue>0);
 const kw=calc({op:'kruskal_wallis',csv:'g,v\nA,1\nA,2\nA,3\nB,7\nB,8\nB,9',delimiter:',',group:'g',response:'v'});near(kw.statistic,3.857142857142857);assert.throws(()=>calc({op:'kruskal_wallis',csv:'g,v\nA,1\nB,2\nB,3\nB,4',delimiter:',',group:'g',response:'v'}));assert.ok(kw.pValue<.1);
 const fr=calc({op:'friedman',csv:'id,a,b,c\n1,1,2,3\n2,2,3,4\n3,3,4,5\n4,4,5,6',delimiter:',',subject:'id',conditions:['a','b','c']});near(fr.statistic,8);
 const ca=calc({op:'cronbach_alpha',csv:'a,b,c\n1,2,3\n2,3,4\n3,4,5\n4,5,6',delimiter:',',columns:['a','b','c']});near(ca.alpha,1);
 const ba=calc({op:'bland_altman',csv:'a,b\n1,2\n2,3\n3,4\n4,5',delimiter:',',methodA:'a',methodB:'b',alpha:.05});near(ba.bias,-1);
 const roc=calc({op:'roc_analysis',csv:'y,s\n1,.9\n1,.8\n0,.7\n0,.1',delimiter:',',label:'y',score:'s'});near(roc.auc,1);
 const knn=calc({op:'knn_classification_cv',csv:'x,y,c\n0,0,A\n0,1,A\n1,0,A\n1,1,B\n9,9,B\n9,8,B\n8,9,B\n8,8,B',delimiter:',',label:'c',features:['x','y'],neighbors:1,folds:2,seed:12,standardize:true});assert.ok(knn.accuracy>=.5&&knn.accuracy<=1);
 const ridge=calc({op:'ridge_regression',csv:'x,y\n1,2\n2,4\n3,6\n4,8',delimiter:',',response:'y',predictors:['x'],lambda:1});assert.ok(ridge.coefficients[1].estimate>0);
 const beta=calc({op:'beta_binomial',successes:12,failures:8,priorAlpha:1,priorBeta:1,credibleLevel:.95});near(beta.mean,13/22);assert.ok(beta.credibleInterval[0]<beta.mean&&beta.mean<beta.credibleInterval[1]);
 near(calc({op:'molar_mass',formula:'Ca(OH)2'}).molarMass,74.092,1e-9);
 near(calc({op:'molar_mass',formula:'CuSO4·5H2O'}).molarMass,249.677,1e-6);
 const qp=calc({op:'qpcr_ddct',csv:data,delimiter:',',sample:'sample',condition:'condition',targetCt:'targetCt',referenceCt:'referenceCt',control:'control',treatment:'treatment'});assert.ok(qp.relativeExpression>0);
 const lr=calc({op:'survival_logrank',csv:'t,e,g\n1,1,A\n2,1,A\n3,0,A\n1,0,B\n2,1,B\n4,1,B',delimiter:',',time:'t',event:'e',group:'g'});assert.ok(lr.pValue>0&&lr.pValue<=1);
});

import {computeResearchAdvanced} from '../cloudflare-rh/src/latex-research-advanced.js';
test('补齐推断统计、均衡双因素设计与化学计量',()=>{
 const calc=t=>computeResearchAdvanced(t,parseResearchCSV,balanceReaction);
 const one=calc({op:'one_sample_ttest',csv:'x\n2\n3\n4\n5',delimiter:',',column:'x',mu0:0,alpha:.05});near(one.mean,3.5);assert.ok(one.pValue<.02);
 const pearson=calc({op:'pearson_test',csv:'x,y\n1,2\n2,4\n3,6\n4,8\n5,10',delimiter:',',left:'x',right:'y',alpha:.05});near(pearson.correlation,1);near(pearson.pValue,0);assert.equal(pearson.ci[0],1);
 const fisher=calc({op:'fisher_exact',table:[[1,9],[11,3]]});assert.ok(fisher.pValue>0&&fisher.pValue<.01);
 const gof=calc({op:'chi_square_gof',observed:[18,22,20],probabilities:[1/3,1/3,1/3]});near(gof.statistic,.4);assert.ok(gof.pValue>.8);
 const tw=calc({op:'two_way_anova',csv:'a,b,y\nA,X,1\nA,X,2\nA,Y,4\nA,Y,5\nB,X,6\nB,X,7\nB,Y,9\nB,Y,10',delimiter:',',factorA:'a',factorB:'b',response:'y'});assert.equal(tw.replicatesPerCell,2);assert.ok(tw.terms.every(v=>Number.isFinite(v.f)));
 const sto=calc({op:'chemical_stoichiometry',equation:'H2 + O2 -> H2O',reactantMoles:{H2:4,O2:1}});assert.equal(sto.limitingReactants[0],'O2');near(sto.products[0].theoreticalMoles,2);near(sto.remaining[0].remainingMoles,2);
});
