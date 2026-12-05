import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readResearchInputs,researchPlanningMessages,parseResearchPlan,bindResearchTable} from '../cloudflare-rh/src/latex-research-ai-plan.js';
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
