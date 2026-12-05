import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-mesh-view.js',import.meta.url),'utf8'),context);const api=context.RHMathMeshView;
const data={vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],triangles:[[0,1,2],[0,1,3],[0,2,3],[1,2,3]]};
test('rotation, zoom and bounded face sampling',()=>{const m=api.prepare(data),a=api.frame(m,0,0,1,640,360),b=api.frame(m,60,30,1,640,360),c=api.frame(m,0,0,2,640,360);assert.notEqual(JSON.stringify(a),JSON.stringify(b));assert.notEqual(JSON.stringify(a),JSON.stringify(c));const x=api.prepare({...data,triangles:Array.from({length:20000},()=>[0,1,2])});assert.equal(x.totalFaces,20000);assert.equal(x.faces.length,2000);assert.equal(api.frame(x,20,30,1,640,360).length,2000)});
test('invalid indices and coordinates rejected',()=>{for(const d of [{...data,triangles:[[0,1,9]]},{...data,triangles:[[0,0,1]]},{...data,vertices:[[Infinity,0,0],[1,0,0],[0,1,0]]}])assert.throws(()=>api.prepare(d));assert.throws(()=>api.frame(api.prepare(data),0,0,99,640,360))});
