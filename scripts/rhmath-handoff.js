'use strict';
function createHandoff(){
 const WEB="https://rhmath.pages.dev",SCHEMA="rhmath-local-handoff/1",LIMITS={ready:0,project:1100000,accepted:0,rejected:0,result:5000000,received:0,cancel:0};
 const need=(ok,msg)=>{if(!ok)throw Error(msg)},nonce=x=>typeof x==="string"&&/^[a-f0-9]{32}$/.test(x),bytes=s=>typeof TextEncoder==="function"?new TextEncoder().encode(s).length:encodeURIComponent(s).replace(/%[0-9A-F]{2}/g,"x").length;
 function localOrigin(port){need(typeof port==="string"&&/^[1-9]\d{3,4}$/.test(port)&&Number(port)>=1024&&Number(port)<=65535,"本机端口须为1024–65535");return "http://127.0.0.1:"+port}
 function fromHash(hash){const m=/^#rhmath-handoff=([a-f0-9]{32})$/.exec(hash);return m?m[1]:null}
 function make(id,type,payload=""){need(nonce(id)&&Object.hasOwn(LIMITS,type)&&typeof payload==="string"&&bytes(payload)<=LIMITS[type]&&(LIMITS[type]===0?payload==="":payload.length>0),"交接消息无效或超限");return {schema:SCHEMA,id,type,payload}}
 function read(event,source,origin,id,allowed){if(!source||event.source!==source||event.origin!==origin)return null;const m=event.data;if(!m||typeof m!=="object"||Array.isArray(m)||Object.keys(m).length!==4||!["schema","id","type","payload"].every(k=>Object.hasOwn(m,k))||m.schema!==SCHEMA||m.id!==id||!allowed.includes(m.type))return null;try{return make(m.id,m.type,m.payload)}catch{return null}}
 function sameProject(a,b){const canonicalProject=x=>{if(!x||!Array.isArray(x.jobs)||!["rhmath-scientific-project/1","rhmath-scientific-project/2"].includes(x.schema))return x;const refs=x.jobs.some(j=>Object.values(j.parameters||{}).some(v=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.hasOwn(v,"$ref")));return !refs&&x.schema.endsWith("/2")?{...x,schema:"rhmath-scientific-project/1"}:x};const normalize=(x,d=0)=>{need(d<=16,"项目嵌套超限");if(Array.isArray(x))return x.map(v=>normalize(v,d+1));if(x!==null&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,normalize(x[k],d+1)]));return x};try{return JSON.stringify(normalize(canonicalProject(a)))===JSON.stringify(normalize(canonicalProject(b)))}catch{return false}}
 function resultFor(record,project){try{return !!record&&record.schema==="rhmath-scientific-project-result/1"&&typeof record.projectJson==="string"&&bytes(record.projectJson)<=1100000&&sameProject(JSON.parse(record.projectJson),project)}catch{return false}}
 return Object.freeze({WEB,SCHEMA,localOrigin,fromHash,make,read,sameProject,resultFor,bytes});
}
Object.defineProperty(globalThis,'RHMathHandoff',{value:createHandoff(),writable:false,configurable:false});
