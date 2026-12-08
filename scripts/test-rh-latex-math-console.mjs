import assert from 'node:assert/strict';
import {test} from 'node:test';
import {MATH_PRESETS,makeMathTask,mathPlotSeries,parseMathTaskJSON,mathResultSummary} from '../cloudflare-rh/src/latex-math-console.js';
import {listExactOperations} from '../cloudflare-rh/src/latex-ai-tools.js';
import {executeMathWorkerMessage} from '../cloudflare-rh/src/latex-math-worker.js';
test('本机数学台所有预设均真实计算且任务协议合法',()=>{
 let id=0;
 for(const p of MATH_PRESETS){
  const values=Object.fromEntries(Object.entries(p.task).filter(([k])=>k!=='op').map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):String(v)]));
  const task=makeMathTask(p,values);assert.deepEqual(task,p.task);
  const r=executeMathWorkerMessage({id:++id,task});assert.equal(r.ok,true,p.title+': '+r.error);assert.equal(r.id,id);assert.ok(r.value.result!==undefined);assert.notEqual(r.value.status,'unresolved',p.title);assert.notEqual(r.value.result?.kind,'unresolved',p.title);
 }
 assert.equal(id,117);
 assert.deepEqual([...new Set(MATH_PRESETS.map(p=>p.task.op))].sort(),listExactOperations());
});
test('数学线程拒绝未授权操作、错误消息和任意代码',()=>{
 for(const message of [null,{id:0,task:{op:'rational'}},{id:1,task:{op:'exec',code:'alert(1)'}},{id:1,task:{op:'certified_constant',name:'pi',digits:5,extra:true}},{id:1,task:{op:'expand',expression:'x'.repeat(13000)}},{id:1,task:{op:'certified_constant',name:'pi',digits:5},extra:1}])assert.equal(executeMathWorkerMessage(message).ok,false);
 assert.throws(()=>makeMathTask(MATH_PRESETS.find(p=>p.task.op==='certified_constant'),{name:'pi',digits:'2.5'}));
});

test('绘图使用精确样本及有限元节点，拒绝非法坐标',()=>{
 const sample=executeMathWorkerMessage({id:1,task:MATH_PRESETS.find(p=>p.task.op==='sample').task});assert.equal(sample.ok,true);assert.equal(mathPlotSeries(sample.value).points.length,49);
 const fem=executeMathWorkerMessage({id:2,task:MATH_PRESETS.find(p=>p.task.op==='poisson_1d_fem').task});assert.equal(fem.ok,true);assert.deepEqual(mathPlotSeries(fem.value).points[2],[.5,.25]);
 assert.equal(mathPlotSeries({result:{kind:'polynomial-samples',points:[['0','0'],['0','1']]}}),null);
});

import {buildAdvancedPlot,projectSurface} from '../cloudflare-rh/src/latex-math-advanced-plot.js';
test('曲面投影、向量场和 ODE 轨迹数据',()=>{
 for(const op of ['surface_samples','vector_field_samples','adaptive_polynomial_ode']){const p=MATH_PRESETS.find(v=>v.task.op===op);const r=executeMathWorkerMessage({id:1,task:p.task});assert.equal(r.ok,true);const data=buildAdvancedPlot(r.value);assert.ok(data);if(op==='surface_samples'){const a=projectSurface(data,0,35),b=projectSurface(data,90,35);assert.equal(a.length,p.task.samples);assert.notDeepEqual(a,b)}}
});

test('完整目录与 JSON 可选参数、结果状态',()=>{
 const task={op:'rational_function_integral',numerator:'1',denominator:'(x^2+1)*(x^2+2)',factors:[{polynomial:'x^2+1',power:1},{polynomial:'x^2+2',power:1}]};assert.deepEqual(parseMathTaskJSON(JSON.stringify(task)),task);assert.equal(executeMathWorkerMessage({id:1,task}).ok,true);
 assert.throws(()=>parseMathTaskJSON('{"op":"exec"}'));assert.throws(()=>parseMathTaskJSON('[]'));assert.throws(()=>parseMathTaskJSON('x'.repeat(12001)));
 assert.equal(mathResultSummary({result:{kind:'approximate-adaptive-ode'}}).state,'approximate');assert.equal(mathResultSummary({status:'unresolved',result:{kind:'unresolved'}}).state,'unresolved');assert.equal(mathResultSummary({result:'3/5'}).rows[0].value,'3/5');
});

test('批量数学任务独立核验、错误隔离和状态摘要',()=>{
 const tasks=[{op:'rational',operator:'add',a:'1/3',b:'2/3'},{op:'certified_elementary',function:'sqrt',x:'-1',digits:10},{op:'determinant',matrix:[['1','2'],['3','4']]}];
 assert.deepEqual(parseMathTaskJSON(JSON.stringify(tasks)),tasks);
 const r=executeMathWorkerMessage({id:1,tasks});assert.equal(r.ok,true);assert.equal(r.value.result.records.length,3);assert.ok(r.value.result.records[1].error);assert.equal(r.value.result.records[2].result,'-2');assert.equal(mathResultSummary(r.value).state,'unresolved');
 assert.equal(executeMathWorkerMessage({id:1,tasks:[]}).ok,false);assert.equal(executeMathWorkerMessage({id:1,tasks:Array(9).fill(tasks[0])}).ok,false);assert.equal(executeMathWorkerMessage({id:1,task:tasks[0],tasks}).ok,false);
 assert.throws(()=>parseMathTaskJSON(JSON.stringify([tasks[0],{op:'exec'}])));
});

import {MATH_INPUT_BYTES,mathUtf8Bytes,mathJsonBytes} from '../cloudflare-rh/src/latex-math-budget.js';
import {parseUnifiedPlan} from '../cloudflare-rh/src/latex-ai-tools.js';
test('工作台、AI计划、Worker统一UTF-8预算及参数白名单',()=>{
 const valid={op:'rational',operator:'add',a:'1/3',b:'2/3'},raw=JSON.stringify(valid);
 assert.equal(mathUtf8Bytes('数学😀'),10);
 assert.equal(mathJsonBytes(valid),mathUtf8Bytes(raw));
 assert.equal(mathJsonBytes(undefined),Infinity);
 assert.deepEqual(parseMathTaskJSON(raw+' '.repeat(MATH_INPUT_BYTES-raw.length)),valid);
 assert.throws(()=>parseMathTaskJSON(raw+' '.repeat(MATH_INPUT_BYTES-raw.length+1)),/字节/);
 const wide={...valid,a:'界'.repeat(4100)},wideRaw=JSON.stringify(wide);
 assert.ok(wideRaw.length<MATH_INPUT_BYTES&&mathJsonBytes(wide)>MATH_INPUT_BYTES);
 assert.throws(()=>parseMathTaskJSON(wideRaw),/字节/);
 assert.match(executeMathWorkerMessage({id:1,task:wide}).error,/字节/);
 assert.match(executeMathWorkerMessage({id:1,tasks:[valid,wide]}).error,/字节/);
 assert.throws(()=>parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:wide}]}),{exact:true}),/字节/);
 for(const bad of [{...valid,extra:1},{op:'rational'},{op:'expand',expression:'x',coefficients:['0','1']}]) {
  assert.throws(()=>parseMathTaskJSON(JSON.stringify(bad)));
  assert.throws(()=>parseMathTaskJSON(JSON.stringify([valid,bad])));
  assert.equal(executeMathWorkerMessage({id:1,task:bad}).ok,false);
 }
 assert.deepEqual(parseUnifiedPlan(JSON.stringify({tasks:[{tool:'exact',task:valid}]}),{exact:true}),[{tool:'exact',task:valid}]);
});
