'use strict';
const input=document.getElementById('input'),result=document.getElementById('result');
let generation=0;
input.addEventListener('input',()=>{generation++;result.textContent=''});
for(const id of ['count','json','sha','clear'])document.getElementById(id).addEventListener('click',async()=>{
 const g=++generation,s=input.value;let output='';
 try{
  if(id==='clear'){input.value='';result.textContent='';return}
  if(s.length>200000)throw Error('文本超限');
  if(id==='count')output=JSON.stringify({characters:[...s].length,han:(s.match(/\p{Script=Han}/gu)||[]).length,lines:s?s.split(/\r\n|\n|\r/).length:0},null,2);
  if(id==='json')output=JSON.stringify(JSON.parse(s),null,2);
  if(id==='sha')output=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
  if(output.length>400000)throw Error('结果超限');
 }catch(e){output=String(e.message||e).slice(0,300)}
 if(g===generation)result.textContent=output;
});
