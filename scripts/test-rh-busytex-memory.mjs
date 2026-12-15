import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inspectDefinedMemory,verifyCapacity} from './verify-rh-busytex-memory.mjs';
const header=[0,97,115,109,1,0,0,0];
function leb(n){const a=[];do{const b=n%128;n=Math.floor(n/128);a.push(b+(n?128:0))}while(n);return a}
const section=(id,b)=>[id,...leb(b.length),...b];
const moduleBytes=(...sections)=>Uint8Array.from([...header,...sections.flat()]);
const memory=(min,max)=>moduleBytes(section(5,[1,1,...leb(min),...leb(max)]));
const baseline=memory(1024,9216),candidate=memory(1024,16384);
assert.deepEqual(inspectDefinedMemory(baseline),{initialPages:1024,maximumPages:9216,initialBytes:67108864,maximumBytes:603979776});
assert.deepEqual(inspectDefinedMemory(candidate),{initialPages:1024,maximumPages:16384,initialBytes:67108864,maximumBytes:1073741824});
assert.throws(()=>inspectDefinedMemory(moduleBytes()),/内存声明/);
assert.throws(()=>inspectDefinedMemory(memory(16384,1024)),/模块验证/);
assert.throws(()=>inspectDefinedMemory(moduleBytes(section(5,[1,0,1]))),/最大值/);
assert.throws(()=>inspectDefinedMemory(moduleBytes(section(5,[1,3,1,2]))),/非共享/);
assert.throws(()=>inspectDefinedMemory(moduleBytes(section(2,[1,1,109,1,110,2,1,1,2]))),/导入内存/);
assert.throws(()=>inspectDefinedMemory(Uint8Array.from([...header,5,10,1,1])),/模块验证/);
assert.throws(()=>inspectDefinedMemory(Uint8Array.from([0,0,0,0,1,0,0,0])),/无效/);
const dir=await mkdtemp(join(tmpdir(),'rh-capacity-test-'));
try{
 const p=join(dir,'engine.wasm');
 await writeFile(p,candidate);
 const got=await verifyCapacity(p,1073741824);
 assert.deepEqual(got,{sha256:createHash('sha256').update(candidate).digest('hex'),bytes:candidate.length,initialPages:1024,maximumPages:16384,initialBytes:67108864,maximumBytes:1073741824,scope:'declared-memory-only-not-compile-readiness'});
 await assert.rejects(verifyCapacity(p,603979776),/声明不符/);
 await assert.rejects(verifyCapacity(p,0),/仅接受/);
 await writeFile(p,baseline);
 await assert.rejects(verifyCapacity(p,603979776),/基线 WASM 摘要不符/);
 await assert.rejects(verifyCapacity(dir,1073741824),/文件超限/);
}finally{await rm(dir,{recursive:true,force:true})}
console.log('PASS: 14 synthetic WASM and file identity assertions; no actual engine compilation');
