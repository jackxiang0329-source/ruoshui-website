import {calculateExact} from './latex-ai-exact.js';
import {validateExactTaskShape} from './latex-ai-tools.js';
export function executeMathWorkerMessage(message){
 const id=message?.id;
 try{
  if(!Number.isSafeInteger(id)||id<1||!message||Object.keys(message).some(k=>!['id','task'].includes(k))||JSON.stringify(message.task).length>12000)throw Error('任务消息无效或过长。');
  const task=validateExactTaskShape(message.task),value=calculateExact(task);
  if(JSON.stringify(value).length>2000000)throw Error('结果超过显示预算。');
  return {id,ok:true,value};
 }catch(e){return {id,ok:false,error:String(e?.message||'本机计算失败').slice(0,300)}}
}
if(typeof self!=='undefined'&&typeof document==='undefined')self.onmessage=e=>self.postMessage(executeMathWorkerMessage(e.data));
