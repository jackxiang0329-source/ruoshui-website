import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('./rhmath-experiments.js',import.meta.url),'utf8'),context);
const api=context.RHMathExperiments;
test('single parameter sweep and numeric comparison CSV',()=>{
 const j={schema:'rhmath-external-job/1',engine:'scipy',operation:'test',parameters:{x:1,y:[2]}},jobs=api.expand(j,'x',[1,2,3]);
 assert.equal(j.parameters.x,1);assert.equal(jobs.length,3);
 const steps=jobs.slice(0,2).map((j,i)=>({index:i+1,status:'completed',jobJson:JSON.stringify(j),resultJson:JSON.stringify({status:'completed',engine:j.engine,operation:j.operation,result:{metric:j.parameters.x**2,nested:[j.parameters.x]}})}));
 const r={schema:'rhmath-scientific-project-result/1',projectJson:JSON.stringify({jobs}),steps};
 assert.equal(api.compare(r,'x',['metric']).csv,'step,parameter,metric,status\n1,1,1,completed\n2,2,4,completed\n3,3,,not-run\n');
 assert.equal(api.compare(r,'x',['nested',0]).rows[1].metric,2);
 for(const fn of [()=>api.expand(j,'x',[1,1]),()=>api.expand(j,'x',[1,2],7),()=>api.expand(j,'y',[1,2]),()=>api.expand({...j,parameters:{x:1,y:{$ref:{step:1,path:['z']}}}},'x',[1,2]),()=>api.compare(r,'x',['constructor']),()=>api.compare(r,'x',['absent']),()=>api.compare({...r,projectJson:JSON.stringify({jobs:[jobs[0],{...jobs[1],parameters:{x:2,y:[9]}},jobs[2]]})},'x',['metric']),()=>api.compare({...r,steps:[{...steps[0],jobJson:JSON.stringify(jobs[1])},steps[1]]},'x',['metric'])])assert.throws(fn);
 assert.equal(api.compare({...r,steps:[steps[0],{index:2,status:'failed',error:'fixture'}]},'x',['metric']).rows[1].metric,null);
});
