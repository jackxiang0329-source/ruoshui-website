'use strict';
// 独立页面与综合页共用控制器；状态、事件和错误严格限制在所属模块根节点。
(()=>{
 const embedded=document.getElementById('rhMeasurement');
 const root=embedded||(document.body?.dataset.rhmathModule==='measurement'?document.body:null);
 if(!root||root.dataset.rhmathMount==='ready')return;
 const prefix=embedded?'rhMeasurement-':'';
 const $=id=>root.querySelector('#'+prefix+id);
 const required=["compute","conversion","convert","example","export","from","import","output","spec","to","value"];
 const api=globalThis.RHMathMeasurement;
 const missing=required.filter(id=>!$(id));
 if(missing.length||!["convert","evaluate"].every(key=>typeof api?.[key]==='function')){
  root.dataset.rhmathMount='error';
  const notice=$('output');if(notice)notice.textContent='本模块资源不完整，请重新加载或使用独立入口；其他模块不受影响。';
  for(const control of root.querySelectorAll('button,input,select,textarea'))control.disabled=true;
  return;
 }
 let latest=null,generation=0;const example={variables:[{name:"m",value:2,unit:"kg",u:.1},{name:"v",value:3,unit:"m/s",u:.2}],expression:{op:"mul",left:.5,right:{op:"mul",left:{var:"m"},right:{op:"pow",arg:{var:"v"},power:2}}},outputUnit:"J",correlation:null,coverageFactor:2};
 const reset=()=>{generation++;latest=null;$("export").disabled=true;$("output").textContent=""};
 $("example").onclick=()=>{reset();$("spec").value=JSON.stringify(example,null,2)};$("example").click();$("spec").oninput=reset;
 $("convert").onclick=()=>{try{if(!$("value").value.trim())throw Error("请输入数值");$("conversion").textContent=String(api.convert(Number($("value").value),$("from").value,$("to").value))+" "+$("to").value}catch(e){$("conversion").textContent=e.message}};
 $("import").onchange=async()=>{const file=$("import").files[0];if(!file)return;reset();const g=generation;try{if(file.size>200000)throw Error("项目文件超过200 KB");const p=JSON.parse(await file.text());if(g!==generation)return;$("spec").value=JSON.stringify(p.schema==="rhmath-measurement-record/1"?p.input:p,null,2);$("output").textContent="已导入待计算项目，旧结果未采用。"}catch(e){if(g===generation)$("output").textContent=e.message}finally{if(g===generation)$("import").value=""}};
 $("compute").onclick=()=>{reset();try{const raw=$("spec").value;if(raw.length>200000)throw Error("项目超限");const input=JSON.parse(raw),result=api.evaluate(input);latest={schema:"rhmath-measurement-record/1",input,result};$("output").textContent=JSON.stringify(result,null,2);$("export").disabled=false}catch(e){$("output").textContent=e.message}};
 $("export").onclick=()=>{if(!latest)return;const url=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="rhmath-measurement.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 root.dataset.rhmathMount='ready';
})();
