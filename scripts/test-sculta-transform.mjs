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


{
 const huge={...a,bboxMin:[1e30,0,0],bboxMax:[1e30+1e16,20,30]};
 assert.throws(()=>transformPlan('a','scale',[2,1,1],[huge]),/精度/);
 assert.throws(()=>transformPlan('a','move',[1e-13,0,0],rows),/精度/);
 assert.throws(()=>transformPlan('a','scale',[1.0000000000001,1,1],rows),/精度/);
 assert.equal(transformPlan('a','move',[1e-12,0,0],rows).statement,'a = a | move(0.000000000001, 0, 0)');
 const decimals={...a,bboxMin:[0.1,0,0],bboxMax:[0.2,20,30]};
 const scaled=transformPlan('a','scale',[2,1,1],[decimals]);
 assert.equal(scaled.statement,'a = a | move(-0.15, -10, -15) | scale(2, 1, 1) | move(0.15, 10, 15)');
 assert.equal(scaled.expected.bboxMin[0],.15+(.1-.15)*2);
 assert.equal(scaled.expected.bboxMax[0],.15+(.2-.15)*2);
 assert.throws(()=>transformPlan('a','scale',[100,100,100],[{...a,volume:Number.MAX_VALUE}]),/范围/);
 assert.throws(()=>transformPlan('a','scale',[.01,.01,.01],[{...a,volume:Number.MIN_VALUE}]),/范围/);
}
console.log('Sculta decimal serialization and finite volume: 9 additional assertions passed');


{
 const far={...a,bboxMin:[1e8,20,0],bboxMax:[1e8+10,40,30]};
 const m=transformPlan('a','move',[1,0,0],[far]);
 assert.ok(!checkTransform([far],[far],m));
 assert.ok(checkTransform([far],[{...far,...m.expected}],m));
 assert.ok(!checkTransform([far],[{...far,...m.expected,bboxMax:[m.expected.bboxMax[0]+0.01,40,30]}],m));
 const tiny={...a,volume:1e-20};
 const unchanged=transformPlan('a','move',[0,0,0],[tiny]);
 assert.ok(checkTransform([tiny],[tiny],unchanged));
 assert.ok(!checkTransform([tiny],[{...tiny,volume:0}],unchanged));
 assert.ok(!checkTransform([tiny],[{...tiny,volume:2e-20}],unchanged));
 assert.ok(!checkTransform([tiny],[{...tiny,volume:-1e-20}],unchanged));
 const stable=transformPlan('a','move',[0,0,0],rows);
 assert.ok(checkTransform(rows,[{...a,bboxMin:[10+1e-8,20,0]},b],stable));
 assert.ok(!checkTransform(rows,[a,{...b,bboxMin:[50.00000001,20,0],bboxMax:[50,40,30]}],stable));
 const flat={...a,bboxMin:[10,20,0],bboxMax:[10,40,30]};
 const flatPlan=transformPlan('a','move',[0,0,0],[flat]);
 assert.ok(!checkTransform([flat],[{...flat,bboxMin:[10+1e-12,20,0]}],flatPlan));
 assert.ok(!checkTransform(rows,[a,{...b,volume:Infinity}],stable));
}
console.log('Sculta origin-independent geometry verification: 11 additional assertions passed');
