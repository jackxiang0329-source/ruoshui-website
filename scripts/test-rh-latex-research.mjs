import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {parseResearchCSV,computeResearch,balanceReaction} from '../cloudflare-rh/src/latex-research-engine.js';
import {RESEARCH_PRESETS,makeResearchTask,researchSummary,researchPreview,researchSearchOptions,resolveResearchSelection,buildResearchPlot,createResearchRecord,verifyResearchRecord} from '../cloudflare-rh/src/latex-research-console.js';
import {executeResearchWorkerMessage} from '../cloudflare-rh/src/latex-research-worker.js';
const csv="time,x,y,group,binary,event,sample,before,after,followup,item1,item2,item3,methodA,methodB,score,condition,targetCt,referenceCt,factorA,factorB,response\n1,1,2.2,A,0,1,S1,3,4,5,1,2,3,2.1,2.2,.1,control,25,20,A,X,1\n2,2,4.1,A,1,0,S2,4,5,6,2,3,4,3.9,4.1,.8,control,26,20,A,X,2\n3,3,5.8,A,0,1,S3,5,6,7,3,4,5,5.7,5.8,.2,control,27,20,A,Y,4\n4,4,8.2,B,1,1,S4,4,3,2,4,5,6,8.0,8.2,.9,treatment,22,20,A,Y,5\n5,5,10.1,B,1,0,S5,5,4,3,5,6,7,10,10.1,.7,treatment,23,20,B,X,6\n6,6,11.9,B,0,1,S6,6,5,4,6,7,8,11.8,11.9,.6,treatment,24,20,B,X,7\n7,7,14.1,B,1,1,S7,7,6,5,7,8,9,14,14.1,.95,treatment,24.5,20,B,Y,9\n8,8,16.2,B,0,1,S8,8,7,6,8,9,10,16,16.2,.3,control,28,20,B,Y,10",base={csv,delimiter:','},near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('科研目录91项真实计算，CSV引号、缺失值及边界',()=>{
 assert.equal(RESEARCH_PRESETS.length,91);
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
 assert.equal(record.engineVersion,'research-2.9.0');
 assert.deepEqual((await verifyResearchRecord(record,{digest})).task,task);
 const legacy=await verifyResearchRecord({...record,engineVersion:'research-2.8.0'},{digest});
 assert.equal(legacy.engineVersion,'research-2.8.0');assert.deepEqual(legacy.task,task);
 await assert.rejects(verifyResearchRecord({...record,engineVersion:'research-2.99.0'},{digest}),/版本/);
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
 const pearson=calc({op:'pearson_test',csv:'x,y\n1,2\n2,4\n3,6\n4,8\n5,10',delimiter:',',left:'x',right:'y',alpha:.05});near(pearson.correlation,1);near(pearson.pValue,0);near(pearson.ci[0],1);
 const fisher=calc({op:'fisher_exact',table:[[1,9],[11,3]]});assert.ok(fisher.pValue>0&&fisher.pValue<.01);
 const gof=calc({op:'chi_square_gof',observed:[18,22,20],probabilities:[1/3,1/3,1/3]});near(gof.statistic,.4);assert.ok(gof.pValue>.8);
 const tw=calc({op:'two_way_anova',csv:'a,b,y\nA,X,1\nA,X,2\nA,Y,4\nA,Y,5\nB,X,6\nB,X,7\nB,Y,9\nB,Y,10',delimiter:',',factorA:'a',factorB:'b',response:'y'});assert.equal(tw.replicatesPerCell,2);assert.ok(tw.terms.every(v=>Number.isFinite(v.f)));
 const sto=calc({op:'chemical_stoichiometry',equation:'H2 + O2 -> H2O',reactantMoles:{H2:4,O2:1}});assert.equal(sto.limitingReactants[0],'O2');near(sto.products[0].theoreticalMoles,2);near(sto.remaining[0].remainingMoles,2);
});

import {computeResearchScience} from '../cloudflare-rh/src/latex-research-science.js';
test('跨学科物理仿真、频谱、生物、生态与机器学习',()=>{
 const run=t=>computeResearchScience(t,parseResearchCSV);
 for(let n=1;n<=20;n++)near(run({op:'heat_equation_1d',initial:[0,1,0],diffusivity:1,dx:1,dt:.25,steps:n}).values[1],.5**n);
 assert.throws(()=>run({op:'heat_equation_1d',initial:[0,1,0],diffusivity:1,dx:1,dt:.6,steps:1}));
 near(run({op:'wave_equation_1d',initial:[0,1,0],velocity:[0,0,0],speed:1,dx:1,dt:.5,steps:1}).values[1],.75);
 near(run({op:'poisson_equation_2d',size:3,source:1,tolerance:1e-10,maxIterations:2}).center,.0625);
 assert.equal(run({op:'poisson_equation_2d',size:9,source:1,tolerance:1e-12,maxIterations:1}).kind,'unresolved');
 near(run({op:'damped_oscillator',mass:1,spring:1,damping:0,position:1,velocity:0,dt:.01,steps:100}).finalPosition,Math.cos(1),1e-8);
 for(const k of [2,4,6,8]){const r=run({op:'welch_psd',values:Array.from({length:128},(_,i)=>Math.cos(2*Math.PI*k*i/32)),sampleRate:32,segmentLength:32});near(r.peakFrequency,k);near(r.integratedPower,.5)}
 near(run({op:'first_order_kinetics',times:[0,1,2,3],concentrations:[1,.5,.25,.125]}).halfLife,1);
 near(run({op:'nernst_potential',standardPotential:1,temperature:298.15,electrons:2,reactionQuotient:1}).potential,1);
 near(run({op:'ecological_diversity',counts:[1,1]}).shannon,Math.LN2);
 near(run({op:'community_dissimilarity',communityA:[1,0],communityB:[0,1]}).brayCurtis,1);
 assert.equal(run({op:'fasta_audit',fasta:'>a\nACGT\n>b\nGG'}).n50,4);
 assert.equal(run({op:'dna_motif_scan',sequence:'ACGT',motif:'ACG'}).count,2);
 near(run({op:'geodesic_distance',latitudeA:0,longitudeA:0,latitudeB:0,longitudeB:90}).distanceKm,Math.PI*6371.0088/2);
 near(run({op:'binary_classifier_metrics',labels:[1,0,1,0],predictions:[1,0,1,0]}).mcc,1);
 near(run({op:'linear_regression_cv',csv:'x,y\n1,2\n2,4\n3,6\n4,8\n5,10\n6,12',delimiter:',',predictor:'x',response:'y',folds:3,seed:123}).rmse,0);
 const task={"op":"binary_neural_network","features":[[-9.5,-1],[-8.5,0],[-7.5,1],[-6.5,-1],[-5.5,0],[-4.5,1],[-3.5,-1],[-2.5,0],[-1.5,1],[-0.5,-1],[0.5,0],[1.5,1],[2.5,-1],[3.5,0],[4.5,1],[5.5,-1],[6.5,0],[7.5,1],[8.5,-1],[9.5,0]],"labels":[0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1],"hidden":4,"epochs":100,"learningRate":0.05,"seed":2026};const ml=run(task);assert.ok(ml.trainingLoss<ml.initialLoss);assert.deepEqual(run(task),ml);assert.equal(ml.trainSize+ml.testSize,20);
 assert.equal(run({op:'ris_bibliography_import',ris:'TY  - JOUR\nDO  - 10.1234/example\nER  -\nTY  - JOUR\nDO  - https://doi.org/10.1234/EXAMPLE\nER  -'}).duplicateRecords.length,1);
});

import {computeResearchApplied} from '../cloudflare-rh/src/latex-research-applied.js';
test('跨学科应用科研与有界流水线',()=>{
 const run=computeResearchApplied;
 near(run({op:'ndvi_raster',red:[[.2,0]],nearInfrared:[[.6,0]]}).grid[0][0],.5);assert.equal(run({op:'ndvi_raster',red:[[.2,0]],nearInfrared:[[.6,0]]}).grid[0][1],null);
 near(run({op:'moran_spatial_autocorrelation',values:[1,2,3],weights:[[0,1,0],[1,0,1],[0,1,0]]}).moranI,0);
 near(run({op:'gini_lorenz',values:[1,1,1]}).gini,0);near(run({op:'gini_lorenz',values:[0,0,3]}).gini,2/3);
 near(run({op:'difference_in_differences',treatedBefore:[1,2],treatedAfter:[4,5],controlBefore:[1,2],controlAfter:[2,3]}).estimate,2);
 near(run({op:'cohen_kappa',ratingsA:['a','b'],ratingsB:['a','b']}).kappa,1);
 near(run({op:'cohort_risk_comparison',exposedEvents:30,exposedTotal:100,controlEvents:15,controlTotal:100}).riskRatio,2);
 near(run({op:'stress_strain_modulus',strain:[0,.001,.002],stress:[0,100,200],elasticPoints:3}).elasticModulus,100000,1e-6);
 near(run({op:'weibull_reliability',shape:2,scale:100,times:[0,100]}).survival[1],Math.exp(-1));
 near(run({op:'time_weighted_mean',times:[0,1,3],values:[0,1,3]}).mean,1.5);
 const im=run({op:'raster_image_metrics',reference:[[1,2]],candidate:[[1,2]],peak:255});near(im.globalSSIM,1);assert.equal(im.psnr,null);
 const cpm=run({op:'rna_cpm_normalization',geneIds:['a','b'],counts:[[1,3],[3,1]]});near(cpm.cpm[0][0],250000);near(cpm.cpm[1][0]+cpm.cpm[0][0],1e6);
 near(run({op:'life_cycle_inventory',activities:[2,3],emissionFactors:[4,5]}).total,23);
 const r=executeResearchWorkerMessage({id:1,task:{"op":"research_pipeline","tasks":[{"op":"data_clean","csv":"x,y\n1,2\n1,2\n2,4\n3,6","delimiter":",","columns":["x","y"],"dropMissing":true,"dropDuplicates":true},{"op":"describe","usePreviousCSV":true,"columns":["x","y"]}]}});assert.equal(r.ok,true);assert.equal(r.result.completedSteps,2);near(r.result.steps[1].result.columns[0].mean,2);
 const fail=executeResearchWorkerMessage({id:2,task:{op:'research_pipeline',tasks:[{op:'describe',usePreviousCSV:true,columns:['x']},{op:'unit_conversion',value:1,from:'atm',to:'kPa'}]}});assert.equal(fail.result.failedStep,1);assert.equal(fail.result.steps.length,1);
 assert.equal(executeResearchWorkerMessage({id:3,task:{op:'research_pipeline',tasks:[{op:'research_pipeline',tasks:[]}]}}).result.failedStep,1);
});

import {computeResearchNumerical} from '../cloudflare-rh/src/latex-research-numerical.js';
import {EXTERNAL_ENGINE_PRESETS,createExternalJob,verifyExternalProject,resolveProjectJob} from '../cloudflare-rh/src/latex-research-external.js';
function runNumericalChecks(run,near,assert){
 for(let n=3;n<=32;n++){const nodes=Array.from({length:n},(_,i)=>i/(n-1)),r=run({op:"fem_diffusion_1d",nodes,conductivity:Array(n-1).fill(1),source:Array(n-1).fill(1),leftValue:0,rightValue:0});nodes.forEach((x,i)=>near(r.values[i],x*(1-x)/2,1e-8))}
 const tr=run({op:"fem_truss_2d",nodes:[[0,0],[2,0]],elements:[[0,1,1000,2]],loads:[0,0,10,0],fixedDofs:[0,1,3]});near(tr.displacements[1][0],.01);near(tr.members[0].axialForce,10);near(tr.reactions[0].force,-10);
 assert.throws(()=>run({op:"fem_truss_2d",nodes:[[0,0],[2,0]],elements:[[0,1,1000,2]],loads:[0,0,10,0],fixedDofs:[0,1]}));
 for(let n=2;n<=20;n++){const M=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?4:Math.abs(i-j)===1?1:0)),rhs=M.map(r=>r.reduce((s,v)=>s+v,0)),r=run({op:"conjugate_gradient",matrix:M,rhs,tolerance:1e-10,maxIterations:100});r.solution.forEach(v=>near(v,1,1e-8))}
 for(let n of [8,16,32,64,128,256,512,1024]){const r=run({op:"fft_spectrum",values:Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*i/n)),sampleRate:n});near(r.points[1][1],1);near(r.energyFrequency,r.energyTime,1e-7);near(r.reconstructionError,0)}
 const m=run({op:"bayesian_normal_mcmc",observations:[1,2,3,4,5],knownSD:2,priorMean:0,priorSD:3,proposalSD:1,draws:8000,burnIn:1000,seed:2026});near(m.posteriorMean,m.analyticMean,.15);
 const fq=run({op:"fastq_quality",fastq:"@r1\nACGT\n+\nIIII\n@r2\nACGT\n+\n!!!!",minMeanQuality:20});near(fq.records[0].expectedErrors,.0004);near(fq.records[1].expectedErrors,4);
}
test('有限元、CG、MCMC、FFT及FASTQ独立对照',()=>runNumericalChecks(computeResearchNumerical,near,assert));

test('CG相对残差尺度不变性与极小右端',()=>{
 const solve=(matrix,rhs,tolerance=1e-10,maxIterations=20)=>computeResearchNumerical({op:'conjugate_gradient',matrix,rhs,tolerance,maxIterations});
 for(const scale of [1e-200,1e-20,1,1e20]){
  const r=solve([[4,1],[1,3]],[5*scale,4*scale]);
  assert.equal(r.converged,true);assert.ok(r.iterations>0);
  for(const v of r.solution)assert.ok(Math.abs(v/scale-1)<1e-10);
  assert.ok(r.relativeResidual<=1e-10);
 }
 const tiny=solve([[1]],[Number.MIN_VALUE]);
 assert.equal(tiny.solution[0],Number.MIN_VALUE);assert.equal(tiny.converged,true);
 const zero=solve([[4,1],[1,3]],[0,0]);
 assert.deepEqual(zero.solution,[0,0]);assert.equal(zero.iterations,0);assert.equal(zero.relativeResidual,0);
 const partial=solve([[4,1],[1,3]],[5e-20,4e-20],1e-12,1);
 assert.equal(partial.converged,false);assert.ok(partial.relativeResidual>1e-12);
});

test('专业引擎白名单任务协议及流水线待执行门禁',()=>{
 for(const p of EXTERNAL_ENGINE_PRESETS){const r=executeResearchWorkerMessage({id:1,task:{op:'external_engine_job',job:p.job}});assert.equal(r.ok,true);assert.equal(r.result.status,'awaiting-external-execution');assert.deepEqual(r.result.manifest,p.job);}
 assert.throws(()=>createExternalJob({op:'external_engine_job',job:{...EXTERNAL_ENGINE_PRESETS[0].job,operation:'exec'}}));
 const r=executeResearchWorkerMessage({id:2,task:{op:'research_pipeline',tasks:[{op:'external_engine_job',job:EXTERNAL_ENGINE_PRESETS[0].job},{op:'unit_conversion',value:1,from:'atm',to:'kPa'}]}});assert.equal(r.ok,true);assert.equal(r.result.failedStep,1);assert.equal(r.result.completedSteps,0);assert.equal(r.result.steps[0].status,'awaiting-external-execution');
});

test('外部模板与本机目录逐项一致及跨语言结果完整性检查',async()=>{
 const {readFile}=await import('node:fs/promises');
 const local=JSON.parse(await readFile(new URL('./rhmath-lab-catalog.json',import.meta.url),'utf8'));
 assert.ok(EXTERNAL_ENGINE_PRESETS.length>=63);
 assert.equal(new Set(local.map(x=>x.job.operation)).size,local.length);
 assert.deepEqual(EXTERNAL_ENGINE_PRESETS,local);
 for(const p of EXTERNAL_ENGINE_PRESETS)assert.equal(createExternalJob({op:'external_engine_job',job:p.job}).status,'awaiting-external-execution');
 const digest=async s=>createHash('sha256').update(s).digest('hex'),job=EXTERNAL_ENGINE_PRESETS.find(p=>p.job.operation==='sympy_exact_system').job;
 const result={schema:'rhmath-external-result/1',status:'completed',engine:job.engine,operation:job.operation,engineVersion:'1.14.0',pythonVersion:'3.13.0',result:{solution:[['2','1']],scope:'fixture'}},jobJson=JSON.stringify(job),resultJson=JSON.stringify(result);
 const step={index:1,status:'completed',jobJson,resultJson,jobSha256:await digest(jobJson),resultSha256:await digest(resultJson)},record={schema:'rhmath-scientific-project-result/1',steps:[step],completedSteps:1,failedStep:null};
 const v=await verifyExternalProject(record,{digest});assert.equal(v.completedSteps,1);assert.deepEqual(v.steps[0].result.result.solution,[['2','1']]);
 await assert.rejects(verifyExternalProject({...record,steps:[{...step,resultJson:resultJson+' '}]},{digest}),/指纹/);
 await assert.rejects(verifyExternalProject({...record,completedSteps:2},{digest}),/统计/);
 const wrong=JSON.stringify({...result,engine:'other'});await assert.rejects(verifyExternalProject({...record,steps:[{...step,resultJson:wrong,resultSha256:await digest(wrong)}]},{digest}),/不匹配/);
});

test('科研项目原始清单与执行任务对照核验',async()=>{
 const digest=async s=>createHash('sha256').update(s).digest('hex'),job=EXTERNAL_ENGINE_PRESETS[0].job,jobJson=JSON.stringify(job),resultJson=JSON.stringify({schema:'rhmath-external-result/1',status:'completed',engine:job.engine,operation:job.operation,engineVersion:'test',pythonVersion:'test',result:{scope:'fixture'}}),step={index:1,status:'completed',jobJson,resultJson,jobSha256:await digest(jobJson),resultSha256:await digest(resultJson)},projectJson=JSON.stringify({schema:'rhmath-scientific-project/1',jobs:[job]}),r={schema:'rhmath-scientific-project-result/1',steps:[step],completedSteps:1,failedStep:null,projectJson,projectSha256:await digest(projectJson)};
 assert.equal((await verifyExternalProject(r,{digest})).originalProjectVerified,true);
 await assert.rejects(verifyExternalProject({...r,projectJson:projectJson+' '},{digest}),/指纹/);
 const wrong=JSON.stringify({schema:'rhmath-scientific-project/1',jobs:[EXTERNAL_ENGINE_PRESETS[1].job]});await assert.rejects(verifyExternalProject({...r,projectJson:wrong,projectSha256:await digest(wrong)},{digest}),/不匹配/);
 const incomplete=JSON.stringify({schema:'rhmath-scientific-project/1',jobs:[job,job]});await assert.rejects(verifyExternalProject({...r,projectJson:incomplete,projectSha256:await digest(incomplete)},{digest}),/完成数/);
});

test('跨任务引用解析与环境清单核验',async()=>{
 const digest=async s=>createHash('sha256').update(s).digest('hex'),first=EXTERNAL_ENGINE_PRESETS.find(p=>p.job.operation==='scipy_transport_fvm').job,second=EXTERNAL_ENGINE_PRESETS.find(p=>p.job.operation==='scipy_bootstrap_mean').job;
 const raw={...second,parameters:{...second.parameters,values:{$ref:{step:1,path:['values']}}}},output={schema:'rhmath-external-result/1',status:'completed',engine:first.engine,operation:first.operation,engineVersion:'test',pythonVersion:'test',result:{values:[1,2,3],scope:'fixture'}};
 const resolved=resolveProjectJob(raw,[output]);assert.deepEqual(resolved.parameters.values,[1,2,3]);
 for(const ref of [{step:2,path:['values']},{step:1,path:['__proto__']},{step:1,path:['values',9]},{step:true,path:['values']}])assert.throws(()=>resolveProjectJob({...raw,parameters:{...raw.parameters,values:{$ref:ref}}},[output]));
 const bundle=async (index,job,r)=>{const jobJson=JSON.stringify(job),resultJson=JSON.stringify(r);return {index,status:'completed',jobJson,resultJson,jobSha256:await digest(jobJson),resultSha256:await digest(resultJson)}};
 const b=await bundle(2,resolved,{...output,operation:second.operation,result:{mean:2,scope:'fixture'}}),a=await bundle(1,first,output),projectJson=JSON.stringify({schema:'rhmath-scientific-project/2',jobs:[first,raw]}),environmentJson=JSON.stringify({schema:'rhmath-execution-environment/1',packages:{scipy:'test'},sourceSha256:{'test.py':await digest('test')}}),record={schema:'rhmath-scientific-project-result/1',steps:[a,b],completedSteps:2,failedStep:null,projectJson,projectSha256:await digest(projectJson),environmentJson,environmentSha256:await digest(environmentJson)};
 const checked=await verifyExternalProject(record,{digest});assert.equal(checked.completedSteps,2);assert.equal(checked.environment.packages.scipy,'test');
 await assert.rejects(verifyExternalProject({...record,environmentJson:environmentJson+' '},{digest}),/环境指纹/);
 const wrong=await bundle(2,{...resolved,parameters:{...resolved.parameters,values:[9]}},JSON.parse(b.resultJson));await assert.rejects(verifyExternalProject({...record,steps:[a,wrong]},{digest}),/不匹配/);
});

 test('有界结果预览保留原数据并避免遍历全部大型数组',()=>{
  const a=Array.from({length:100000},(_,i)=>i), original={data:a,notes:'x'.repeat(100000)};
  const r=researchPreview(original);assert.ok(r.truncated);assert.ok(r.text.length<25000);assert.equal(original.data.length,100000);assert.equal(original.notes.length,100000);
  const small={kind:'fixture',data:[1,2,3]};assert.deepEqual(JSON.parse(researchPreview(small).text),small);assert.equal(researchPreview(small).truncated,false);
  let reads=0;const p=new Proxy(a,{get(target,key,receiver){if(typeof key==='string'&&/^[0-9]+$/.test(key))reads++;return Reflect.get(target,key,receiver)}});researchPreview(p);assert.ok(reads>0&&reads<1501);
 });

test('统一科研检索可定位全部专业方法并生成对应任务',()=>{
 const all=researchSearchOptions(); assert.equal(all.length,RESEARCH_PRESETS.length+EXTERNAL_ENGINE_PRESETS.length);
 assert.equal(new Set(all.map(x=>x.value)).size,all.length);
 for(const e of EXTERNAL_ENGINE_PRESETS){const key="external:"+e.job.operation,options=researchSearchOptions(e.job.operation);assert.ok(options.some(x=>x.value===key));const p=resolveResearchSelection(key);assert.equal(p.op,"external_engine_job");assert.deepEqual(p.params.job,e.job);assert.deepEqual(makeResearchTask(p,{job:JSON.stringify(p.params.job)},"",",").job,e.job)}
 assert.ok(researchSearchOptions("克里金").some(x=>x.value==="external:scipy_ordinary_kriging"));
 assert.ok(researchSearchOptions("天文学").some(x=>x.value==="external:scipy_kepler_elliptic"));assert.ok(researchSearchOptions("微生物组").some(x=>x.value==="external:numpy_compositional_clr"));assert.equal(new Set(researchSearchOptions().filter(x=>x.value.startsWith("external:")).map(x=>x.category)).size,13);
 assert.equal(resolveResearchSelection("external:unregistered"),null);assert.equal(resolveResearchSelection(""),null);assert.equal(resolveResearchSelection("1x"),null);
 assert.equal(researchSearchOptions("不存在的科研算法名称").length,0);
 assert.equal(resolveResearchSelection("0"),RESEARCH_PRESETS[0]);
});
