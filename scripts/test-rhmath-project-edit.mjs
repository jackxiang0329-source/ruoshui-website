import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-project-edit.js',import.meta.url),'utf8'),ctx);
const a=ctx.RHMathProjectEdit;
const job=(operation,x)=>({schema:'rhmath-external-job/1',engine:'numpy',operation,parameters:{x}});
const ref=(step)=>({$ref:{step,path:['values',0]}});
const fixture=()=>[job('a',1),job('b',2),job('c',ref(1)),job('d',ref(3))];
test('move and remove independent tasks without changing reference identities',()=>{
 const original=fixture(),before=JSON.stringify(original),m=a.move(original,1,3);
 assert.equal(m.map(x=>x.operation).join(','),'a,c,d,b');assert.equal(m[1].parameters.x.$ref.step,1);assert.equal(m[2].parameters.x.$ref.step,2);
 const r=a.remove(original,1);assert.equal(r[2].parameters.x.$ref.step,2);assert.equal(JSON.stringify(original),before);
});
test('reject dependency deletion, future reference, malformed paths and invalid edits',()=>{
 const p=fixture();assert.throws(()=>a.remove(p,0));assert.throws(()=>a.move(p,0,2));assert.throws(()=>a.replace(p,2,job('other',1)));assert.throws(()=>a.replace(p,2,job('c',ref(4))));
 assert.throws(()=>a.inspect([job('a',1),job('b',{$ref:{step:1,path:['__proto__']}})]));
 assert.throws(()=>a.remove(p,8));assert.throws(()=>a.manifest([]));
});
test('edit same operation and preserve independent graph and project schema',()=>{
 const p=fixture(),q=a.replace(p,2,job('c',ref(2)));
 assert.equal(q[2].parameters.x.$ref.step,2);assert.equal(q[3].parameters.x.$ref.step,3);assert.equal(p[2].parameters.x.$ref.step,1);
 assert.equal(a.manifest(q).schema,'rhmath-scientific-project/2');assert.equal(a.manifest([job('a',1)]).schema,'rhmath-scientific-project/1');
});

test('literal input bounds align with scientific project planner',()=>{
 a.validateValue(Array(8192).fill(0));for(const value of [true,null,Infinity,[{}],Array(8193).fill(0),1e31,"😀".repeat(50001)])assert.throws(()=>a.validateValue(value));
 assert.throws(()=>a.inspect([job('a',[{}])]));
});
