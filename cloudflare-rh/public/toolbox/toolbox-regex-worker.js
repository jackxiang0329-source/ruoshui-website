// Untrusted regex executes only in a disposable dedicated worker.
self.onmessage=({data})=>{
 try{
  const {pattern,flags,input}=data;
  if(typeof pattern!=='string'||pattern.length>512||typeof input!=='string'||input.length>50000||typeof flags!=='string'||!/^[dgimsuvy]*$/.test(flags)||new Set(flags).size!==flags.length)throw Error('正则参数超限或无效');
  const regex=new RegExp(pattern,flags.includes('g')?flags:flags+'g'),matches=[];
  for(const m of input.matchAll(regex)){
   if(matches.length>=1000)throw Error('匹配结果超过1000项');
   matches.push({index:m.index,text:m[0],groups:m.slice(1).map(x=>x??null),named:m.groups??null});
  }
  self.postMessage({ok:true,matches});
 }catch(e){self.postMessage({ok:false,error:String(e.message||e).slice(0,200)})}
};
