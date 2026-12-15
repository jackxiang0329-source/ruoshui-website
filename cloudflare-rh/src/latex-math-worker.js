import {MATH_INPUT_BYTES,mathJsonBytes} from './latex-math-budget.js';
import {calculateExact} from './latex-ai-exact.js';
import {validateExactTaskShape} from './latex-ai-tools.js';
const errorText=e=>String(e?.message||'本机计算失败').slice(0,300);
const compute=task=>calculateExact(validateExactTaskShape(task));
export function executeMathWorkerMessage(message){
 const id=message?.id;
 try{
  if(!Number.isSafeInteger(id)||id<1||!message||typeof message!=='object'||Array.isArray(message)||Object.keys(message).some(k=>!['id','task','tasks'].includes(k))||Object.hasOwn(message,'task')===Object.hasOwn(message,'tasks'))throw Error('任务消息无效。');
  const batch=Object.hasOwn(message,'tasks'),payload=batch?message.tasks:message.task;
  if(mathJsonBytes(payload)>MATH_INPUT_BYTES)throw Error('任务消息超出UTF-8字节预算。');
  if(!batch){const value=compute(payload);if(mathJsonBytes(value)>2000000)throw Error('结果超过显示预算。');return {id,ok:true,value}}
  if(!Array.isArray(payload)||payload.length<1||payload.length>8)throw Error('批量任务须1–8项。');
  const records=[];let size=0;
  for(const task of payload){
   let record;try{record=compute(task);const bytes=mathJsonBytes(record);if(bytes>500000||size+bytes>1800000)throw Error('该项结果超过批量显示预算。');size+=bytes}catch(e){record={input:task,error:errorText(e)}}
   records.push(record);
  }
  const value={engine:'RHMath 本机批量计算',result:{kind:'math-batch',records,scope:'各项独立计算；失败、未解决和近似结果分别标记；整批可取消，不承诺全部任务成功。'}};
  if(mathJsonBytes(value)>2000000)throw Error('批量结果超过显示预算。');
  return {id,ok:true,value};
 }catch(e){return {id,ok:false,error:errorText(e)}}
}
if(typeof self!=='undefined'&&typeof document==='undefined')self.onmessage=e=>self.postMessage(executeMathWorkerMessage(e.data));
