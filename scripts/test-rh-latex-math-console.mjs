import assert from 'node:assert/strict';
import {test} from 'node:test';
import {MATH_PRESETS,makeMathTask} from '../cloudflare-rh/src/latex-math-console.js';
import {executeMathWorkerMessage} from '../cloudflare-rh/src/latex-math-worker.js';
test('本机数学台所有预设均真实计算且任务协议合法',()=>{
 let id=0;
 for(const p of MATH_PRESETS){
  const values=Object.fromEntries(Object.entries(p.task).filter(([k])=>k!=='op').map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):String(v)]));
  const task=makeMathTask(p,values);assert.deepEqual(task,p.task);
  const r=executeMathWorkerMessage({id:++id,task});assert.equal(r.ok,true,p.title+': '+r.error);assert.equal(r.id,id);assert.ok(r.value.result!==undefined);
 }
 assert.ok(id>=30);
});
test('数学线程拒绝未授权操作、错误消息和任意代码',()=>{
 for(const message of [null,{id:0,task:{op:'rational'}},{id:1,task:{op:'exec',code:'alert(1)'}},{id:1,task:{op:'certified_constant',name:'pi',digits:5,extra:true}},{id:1,task:{op:'expand',expression:'x'.repeat(13000)}},{id:1,task:{op:'certified_constant',name:'pi',digits:5},extra:1}])assert.equal(executeMathWorkerMessage(message).ok,false);
 assert.throws(()=>makeMathTask(MATH_PRESETS.find(p=>p.task.op==='certified_constant'),{name:'pi',digits:'2.5'}));
});
