// Read-only candidate memory identity inspection; no binary rewriting or network.
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const PAGE=65536,MAX_FILE=128*1024*1024;
export function inspectDefinedMemory(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>MAX_FILE||Buffer.from(bytes.subarray(0,8)).toString('hex')!=='0061736d01000000')throw Error('无效或超限 WASM');
 // WebAssembly.validate rejects malformed sections/imports before interpreting limits.
 if(!WebAssembly.validate(bytes))throw Error('WASM 模块验证失败');
 const module=new WebAssembly.Module(bytes);
 if(WebAssembly.Module.imports(module).some(row=>row.kind==='memory'))throw Error('不支持导入内存的候选；须另行验证宿主限制');
 let p=8,found=null;
 function u32(end){let n=0;for(let i=0;i<5;i++){if(p>=end)throw Error('截断的 WASM 整数');const v=bytes[p++];if(i===4&&(v&240))throw Error('WASM 整数超限');n+=(v&127)*2**(7*i);if(!(v&128))return n}throw Error('WASM 整数超限')}
 while(p<bytes.length){
  const id=bytes[p++],length=u32(bytes.length),end=p+length;
  if(end>bytes.length)throw Error('截断的 WASM 区段');
  if(id===5){
   if(found||u32(end)!==1||u32(end)!==1)throw Error('仅接受单个带最大值的非共享 wasm32 内存');
   const initial=u32(end),maximum=u32(end);
   if(p!==end||initial>maximum||maximum>65536)throw Error('无效 WASM 内存声明');
   found={initialPages:initial,maximumPages:maximum,initialBytes:initial*PAGE,maximumBytes:maximum*PAGE};
  }
  p=end;
 }
 if(!found)throw Error('无可验证的内存声明');
 return found;
}
export async function verifyCapacity(path,expected){
 if(![603979776,1073741824].includes(expected))throw Error('仅接受固定基线或 1 GiB 实验目标');
 const info=await stat(path);if(!info.isFile()||info.size>MAX_FILE)throw Error('文件超限');
 const bytes=await readFile(path),memory=inspectDefinedMemory(bytes);
 if(memory.initialBytes!==67108864||memory.maximumBytes!==expected)throw Error('WASM 内存声明不符');
 const sha256=createHash('sha256').update(bytes).digest('hex');
 if(expected===603979776&&sha256!=='8d1988fc58cd1611c3cbd6bd986c3e607e5ff44f1d94252207ff7aae4cee72e0')throw Error('基线 WASM 摘要不符');
 return {sha256,bytes:bytes.length,...memory,scope:'declared-memory-only-not-compile-readiness'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==4)throw Error('用法: node scripts/verify-rh-busytex-memory.mjs <busytex.wasm> <603979776|1073741824>');
 console.log(await verifyCapacity(process.argv[2],Number(process.argv[3])));
}
