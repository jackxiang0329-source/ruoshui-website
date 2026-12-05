import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readResearchInputs,researchPlanningMessages,parseResearchPlan,bindResearchTable,buildOfflineResearchPlan} from '../cloudflare-rh/src/latex-research-ai-plan.js';
const presets=[{title:'filter',job:{operation:'filter',engine:'scipy',parameters:{samples:[],rate:1}}},{title:'spectrum',job:{operation:'spectrum',engine:'numpy',parameters:{values:[],rate:1}}}];
const data={samples:[17.313,29.812,31.15],rate:64};
const step={operation:'filter',bindings:{samples:{input:'samples'},rate:{input:'rate'}}};
const second={operation:'spectrum',bindings:{values:{ref:{step:1,path:['values']}},rate:{input:'rate'}}};
const plan=steps=>JSON.stringify({schema:'rhmath-ai-research-plan/1',steps});
test('metadata only, original local values and references',()=>{
 const messages=researchPlanningMessages('filter spectrum',data,presets,{},[]);
 assert.ok(!messages[1].content.includes('17.313'));assert.ok(!messages[1].content.includes('"rate":64'));
 const r=parseResearchPlan(plan([step,second]),presets,data);
 assert.equal(r.status,'ready-for-review');assert.deepEqual(r.project.jobs[0].parameters.samples,data.samples);assert.equal(r.project.jobs[1].parameters.values.$ref.step,1);
 assert.equal(r.project.schema,'rhmath-scientific-project/2');
});
test('missing data blocks project creation',()=>{
 const r=parseResearchPlan(plan([{...step,bindings:{...step.bindings,rate:{missing:true}}}]),presets,data);
 assert.equal(r.status,'missing-inputs');assert.equal(r.project,null);assert.equal(r.missing[0].parameter,'rate');
 assert.equal(parseResearchPlan(plan([]),presets,data).status,'no-plan');
});
test('reject literal data, unknown operations, future references and unsafe paths',()=>{
 for(const bad of [{...step,operation:'arbitrary_python'},{...step,bindings:{...step.bindings,rate:64}},{...step,bindings:{...step.bindings,rate:{input:'absent'}}},{...step,bindings:{...step.bindings,rate:{ref:{step:1,path:['x']}}}},{...step,bindings:{...step.bindings,rate:{missing:true,code:'x'}}},second])assert.throws(()=>parseResearchPlan(plan([bad]),presets,data));
 assert.throws(()=>parseResearchPlan(plan([step,{...second,bindings:{...second.bindings,values:{ref:{step:1,path:['constructor']}}}}]),presets,data));
 assert.throws(()=>readResearchInputs('{"__proto__":1}'));assert.throws(()=>readResearchInputs('{"x":null}'));assert.throws(()=>readResearchInputs('{"x":1e999}'));
});

test('explicit table binding preserves identifiers, row order and existing fields',()=>{
 const t={headers:['id','time','y'],rows:[['001','0','1.2'],['002','1','2.3']]};
 const result=bindResearchTable(t,[{column:'id',name:'subjects',type:'string'},{column:'y',name:'samples',type:'number'}],{sampleRate:64});
 assert.deepEqual(result,{sampleRate:64,subjects:['001','002'],samples:[1.2,2.3]});
 assert.throws(()=>bindResearchTable(t,[{column:'y',name:'sampleRate',type:'number'}],{sampleRate:64}));
 assert.throws(()=>bindResearchTable({headers:['x'],rows:[['1'],['']]},[{column:'x',name:'x',type:'number'}],{}));
 assert.throws(()=>bindResearchTable({headers:['x'],rows:[['0x10']]},[{column:'x',name:'x',type:'number'}],{}));
 assert.throws(()=>bindResearchTable(t,[{column:'id',name:'__proto__',type:'string'}],{}));
});
test('all actual operation manifests and all actual recipe dependencies round-trip',()=>{
 const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
 const catalog=read('./rhmath-lab-catalog.json'),recipes=read('./rhmath-scientific-recipes.json');
 for(const p of catalog){const data=p.job.parameters;const r=parseResearchPlan(plan([{operation:p.job.operation,bindings:Object.fromEntries(Object.keys(data).map(k=>[k,{input:k}]))}]),catalog,data);assert.deepEqual(r.project.jobs[0],p.job)}
 for(const r of recipes){const data={},steps=r.project.jobs.map((j,i)=>({operation:j.operation,bindings:Object.fromEntries(Object.entries(j.parameters).map(([k,v])=>{if(v&&typeof v==='object'&&!Array.isArray(v)&&v.$ref)return [k,{ref:v.$ref}];const name='s'+(i+1)+'_'+k;data[name]=v;return [k,{input:name}] }))}));assert.deepEqual(parseResearchPlan(plan(steps),catalog,data).project,r.project)}
});

import './rhmath-research-finder.js';
function offlineTests(api,catalog,recipes,finder,disc){
 let n=0;const ok=(x,m)=>{if(!x)throw Error(m);n++},bad=(fn,m)=>{let caught=false;try{fn()}catch{caught=true}ok(caught,m)};
 const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
 const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
 for(const p of catalog){const sel={type:"operation",id:p.job.operation},data=p.job.parameters;let r=api(sel,catalog,recipes,data);ok(r.status==="ready-for-review","complete "+sel.id);ok(equal(r.project.jobs[0],p.job),"preserve values "+sel.id);r=api(sel,catalog,recipes,{});ok(r.project===null&&r.missing.length===Object.keys(data).length,"no sample leakage "+sel.id)}
 for(const r of recipes){const data={};r.project.jobs.forEach((j,i)=>{for(const [k,v] of Object.entries(j.parameters)){if(!(v&&typeof v==="object"&&!Array.isArray(v)&&v.$ref))data["s"+(i+1)+"_"+k]=v}});const result=api({type:"recipe",id:r.id},catalog,recipes,data);ok(result.status==="ready-for-review","complete recipe "+r.id);ok(equal(result.project.jobs,r.project.jobs),"recipe reference preservation "+r.id);ok(api({type:"recipe",id:r.id},catalog,recipes,{}).project===null,"recipe no sample leakage")}
 const recipe=recipes.find(r=>r.id==="stress-load-comparison");const shared=api({type:"recipe",id:recipe.id},catalog,recipes,{sigmaX:1,sigmaY:2,tauXY:3});ok(shared.project===null&&shared.missing.length===6,"ambiguous repeated parameter names");
 ok(api({type:"operation",id:"numpy_gini"},catalog,recipes,{values:1}).project===null,"reject wrong broad type");
 bad(()=>api({type:"operation",id:"unregistered"},catalog,recipes,{}),"unknown operation");
 for(const [q,id] of [["随机效应Meta分析","scipy_meta_paule_mandel"],["测量一致性","numpy_bland_altman"],["假发现率","numpy_fdr_bh"],["薄膜反射率","numpy_thin_film_reflectance"]])ok(finder.find(q,catalog,disc,recipes).some(x=>x.id===id),"retrieval "+id);
 const start=Date.now();for(let i=0;i<100;i++)api({type:"operation",id:"numpy_gini"},catalog,recipes,{values:[1,2,3]});return {assertions:n,meanMs:(Date.now()-start)/100};
}
test('offline binding all registered methods and workflows, no sample leakage',()=>{const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));const report=offlineTests(buildOfflineResearchPlan,read('./rhmath-lab-catalog.json'),read('./rhmath-scientific-recipes.json'),globalThis.RHMathResearchFinder,read('./rhmath-research-disciplines.json'));assert.ok(report.assertions>600)});
