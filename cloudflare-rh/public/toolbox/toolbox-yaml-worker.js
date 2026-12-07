// Isolated, bounded conversion of a JSON-compatible YAML subset; no network inputs.
import {load,dump,JSON_SCHEMA} from '/static/ocr/yaml.mjs';
function normalize(value){
 const seen=new WeakSet();let count=0,chars=0;
 function visit(v,depth){
  if(++count>10000||depth>40)throw Error('数据节点或嵌套深度超限');
  if(v===null||typeof v==='boolean')return v;
  if(typeof v==='string'){chars+=v.length;if(chars>100000)throw Error('文本超限');return v}
  if(typeof v==='number'){if(!Number.isFinite(v)||Number.isInteger(v)&&!Number.isSafeInteger(v))throw Error('非有限数或不安全整数，请将大整数加引号');return v}
  if(typeof v!=='object'||seen.has(v))throw Error('不支持引用、循环或非JSON值');
  seen.add(v);
  if(Array.isArray(v))return v.map(x=>visit(x,depth+1));
  if(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null)throw Error('仅支持JSON对象');
  const out=Object.create(null);
  for(const [k,x] of Object.entries(v)){if(['__proto__','constructor','prototype','<<'].includes(k))throw Error('拒绝特殊对象键');chars+=k.length;if(chars>100000)throw Error('文本超限');out[k]=visit(x,depth+1)}
  return out;
 }
 return visit(value,0);
}
self.onmessage=e=>{
 try{
  const {id,source}=e.data;
  if(typeof source!=='string'||!source.trim()||source.length>40000)throw Error('输入须为1–40000字符');
  let result;
  if(id==='yaml-to-json'){
   // Conservatively reject anchor, alias, tag, directive and merge markers even in literal strings.
   if(/[&*!]|^\s*%|<<\s*:/m.test(source))throw Error('安全子集不接受锚点、别名、显式标签、指令或合并键（含同名标记）');
   result=JSON.stringify(normalize(load(source,{schema:JSON_SCHEMA})),null,2);
  }else if(id==='json-to-yaml'){
   const value=normalize(JSON.parse(source));
   result=dump(value,{schema:JSON_SCHEMA,noRefs:true,sortKeys:false,lineWidth:100});
   if(/[&*!]|^\s*%|<<\s*:/m.test(result))throw Error('输出含安全子集不支持的标记');
   const roundtrip=normalize(load(result,{schema:JSON_SCHEMA}));
   if(JSON.stringify(roundtrip)!==JSON.stringify(value))throw Error('往返校验不一致');
  }else throw Error('未知转换工具');
  if(typeof result!=='string'||result.length>160000)throw Error('结果超限');
  self.postMessage({ok:true,result});
 }catch(e){self.postMessage({ok:false,error:String(e.message||e).slice(0,500)})}
};
