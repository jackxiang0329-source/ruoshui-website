import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
for(const file of ['rhmath-result-explorer.js','rhmath-figures.js'])vm.runInContext(readFileSync(new URL('./'+file,import.meta.url),'utf8'),ctx);
const a=ctx.RHMathResultExplorer;
test('discover vectors, aligned axes, metrics and matrices',()=>{
 const r=a.discover({times:[0,1,2],temperature:[5,6,7],field:[[1,2],[3,4]],rmse:.1});
 const p=r.options.find(p=>p.kind==='line'&&p.title==='temperature');
 assert.equal(p.x.join(','),'0,1,2');assert.equal(p.xLabel,'times');assert.equal(r.scalars[0].value,.1);
 assert.ok(r.options.some(p=>p.kind==='heatmap'));
 for(const q of r.options)assert.ok(ctx.RHMathFigures.build(q).svg.startsWith('<svg'));
});
test('record columns and explicit tensor slices without dropping missing values',()=>{
 const r=a.discover({rows:[{time:1,y:2,bad:null},{time:2,y:3,bad:4}],volume:[[[1,2],[3,4]],[[2,3],[4,5]]]});
 assert.ok(r.options.some(p=>p.title==='rows / y'&&p.xLabel==='time'));
 assert.ok(!r.options.some(p=>p.title==='rows / bad'));
 assert.ok(r.options.some(p=>p.title==='volume / [0]'&&p.kind==='heatmap'));
});
test('bounded discovery, no prototype traversal or nonfinite data',()=>{
 const r=a.discover(JSON.parse('{"__proto__":{"bad":[1,2]},"bad":[1,null],"metrics":{"x":1}}'));
 assert.ok(!r.options.some(p=>p.title.includes('bad')));
 const h=a.discover(Object.fromEntries(Array.from({length:100},(_,i)=>['a'+i,[1,2,3]])));
 assert.ok(h.options.length<=24);assert.equal(h.truncated,true);
 const m=a.discover({vertices:[[0,0,0],[1,0,0],[0,1,0]],triangles:[[0,1,2]]});
 assert.equal(m.options[0].kind,'mesh');assert.ok(ctx.RHMathFigures.build(m.options[0]).obj.includes('f 1 2 3'));
});
