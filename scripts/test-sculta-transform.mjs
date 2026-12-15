import assert from 'node:assert/strict';
import {transformPlan,checkTransform} from '../cloudflare-rh/public/sculta/transform-core.mjs';
const a={"name":"a","bboxMin":[10,20,0],"bboxMax":[20,40,30],"volume":6000,"vertices":8,"triangles":12,"watertight":true},b={"name":"b","bboxMin":[40,20,0],"bboxMax":[50,40,30],"volume":6000,"vertices":8,"triangles":12,"watertight":true},rows=[a,b];
function exercise(assert){
 const m=transformPlan('a','move',[5,-2,0],rows),s=transformPlan('a','scale',[2,0.5,1],rows);
 assert.equal(m.statement,'a = a | move(5, -2, 0)');assert.deepEqual(m.expected.bboxMin,[15,18,0]);assert.deepEqual(m.expected.bboxMax,[25,38,30]);assert.equal(m.expected.volume,6000);
 assert.equal(s.statement,'a = a | move(-15, -30, -15) | scale(2, 0.5, 1) | move(15, 30, 15)');assert.deepEqual(s.expected.bboxMin,[5,25,0]);assert.deepEqual(s.expected.bboxMax,[25,35,30]);assert.equal(s.expected.volume,6000);
 assert.ok(checkTransform(rows,[{...a,...m.expected},b],m));assert.ok(checkTransform(rows,[b,{...a,...s.expected}],s));
 assert.ok(!checkTransform(rows,[{...a,...m.expected},{...b,bboxMin:[41,20,0]}],m));assert.ok(!checkTransform(rows,[{...a,...m.expected,triangles:13},b],m));assert.ok(!checkTransform(rows,[a,b],m));assert.ok(!checkTransform(rows,[{...a,...m.expected,volume:NaN},b],m));assert.ok(!checkTransform(rows,[{...a,...m.expected},{...a,...m.expected}],m));
 assert.throws(()=>transformPlan('a);bad(','move',[0,0,0],rows));assert.throws(()=>transformPlan('a','scale',[0,1,1],rows));assert.throws(()=>transformPlan('a','scale',[101,1,1],rows));assert.throws(()=>transformPlan('a','move',['',0,0],rows));assert.throws(()=>transformPlan('a','move',[Infinity,0,0],rows));assert.throws(()=>transformPlan('a','move',[1000001,0,0],rows));assert.throws(()=>transformPlan('a','rotate',[0,0,0],rows));
}
exercise(assert);
console.log('Sculta transforms: 22 assertions passed');
