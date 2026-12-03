// Bounded SSE decoder for OpenAI-compatible chat. No tool calls or hidden reasoning are rendered.
export function createChatStream(onText=()=>{},limit=1500000){
 let buffer='',data=[],answer='',finished=false,done=false,total=0,reportedModel='';
 function event(){
  if(!data.length)return;
  const raw=data.join('\n');data=[];
  if(raw==='[DONE]'){done=true;return}
  if(done)throw Error('流结束后仍返回数据。');
  let obj;try{obj=JSON.parse(raw)}catch{throw Error('模型返回了无效 SSE 数据。')}
  if(obj.error)throw Error('模型流返回错误。');
  if(typeof obj.model==='string'&&!reportedModel)reportedModel=obj.model.slice(0,200);
  const c=obj.choices?.find(x=>x.index===0)||obj.choices?.[0];
  if(!c)return;
  if(c.delta?.tool_calls||c.delta?.function_call)throw Error('当前对话不支持模型工具调用。');
  if(c.finish_reason!=null){if(c.finish_reason!=='stop')throw Error('模型回复未正常完成：'+String(c.finish_reason).slice(0,50));finished=true}
  const text=c.delta?.content;
  if(typeof text==='string'&&text){answer+=text;if(answer.length>limit)throw Error('模型回复超过限制。');onText(answer)}
 }
 function line(value){
  if(value.endsWith('\r'))value=value.slice(0,-1);
  if(!value){event();return}
  if(value.startsWith('data:'))data.push(value.slice(5).replace(/^ /,''));
 }
 return {
  feed(chunk){
   if(typeof chunk!=='string')throw Error('无效流数据。');
   total+=chunk.length;if(total>limit*4)throw Error('流响应超过限制。');
   buffer+=chunk;let pos;
   while((pos=buffer.indexOf('\n'))!==-1){const l=buffer.slice(0,pos);buffer=buffer.slice(pos+1);line(l)}
  },
  finish(){if(buffer){line(buffer);buffer=''}event();if(!finished||!answer.trim())throw Error('流未正常结束，回复仅为未完成内容。');return {text:answer,model:reportedModel}}
 };
}
