import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateScientificProject,appendScientificJob} from '../cloudflare-rh/src/latex-research-project.js';
const job={schema:"rhmath-external-job/1",engine:"numpy",operation:"fixture",parameters:{x:[1,2]}};
const presets=[{title:"fixture",job}];
const ref={...job,parameters:{x:{$ref:{step:1,path:["values",0]}}}};
test('build a project and retain valid previous-step references',()=>{
 const a=appendScientificJob(null,job,presets);const b=appendScientificJob(a,ref,presets);
 assert.equal(a.jobs.length,1);assert.equal(b.schema,"rhmath-scientific-project/2");assert.equal(b.jobs.length,2);
 const r=validateScientificProject(b,presets);assert.equal(r.hasRefs,true);assert.deepEqual(r.engines,["numpy"]);assert.notEqual(r.project,b);
});
test('reject unknown algorithms, extra fields and invalid references',()=>{
 for(const j of [{...job,operation:"unknown"},{...job,parameters:{x:[1],y:2}},{...job,parameters:{x:[Infinity]}},ref])assert.throws(()=>appendScientificJob(null,j,presets));
 const p=appendScientificJob(null,job,presets);
 for(const path of [["__proto__"],["constructor"],[-1],[],["prototype"]])assert.throws(()=>appendScientificJob(p,{...ref,parameters:{x:{$ref:{step:1,path}}}},presets));
 assert.throws(()=>appendScientificJob(p,{...ref,parameters:{x:{$ref:{step:2,path:["values"]}}}},presets));
 assert.throws(()=>validateScientificProject({...p,extra:true},presets));
});
test('enforce count, UTF-8 size and numeric bounds',()=>{
 let p=null;for(let i=0;i<8;i++)p=appendScientificJob(p,job,presets);assert.throws(()=>appendScientificJob(p,job,presets));
 assert.throws(()=>appendScientificJob(null,{...job,parameters:{x:[1e31]}},presets));
 assert.throws(()=>appendScientificJob(null,{...job,parameters:{x:Array(8).fill("汉".repeat(50000))}},presets));
});
