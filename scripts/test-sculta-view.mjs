import assert from 'node:assert/strict';
import {clipSettings,appearance} from '../cloudflare-rh/public/sculta/view-core.mjs';
const b={min:[-1,-2,-3],max:[1,2,3]},a={color:'#AB12CD',roughness:'.5',metalness:0,wireframe:false};
assert.equal(clipSettings('x',50,false,b).position,0);assert.equal(clipSettings('y',0,false,b).constant,2);assert.equal(clipSettings('z',100,true,b).constant,3);assert.equal(clipSettings('z',25,false,b).position,-1.5);assert.equal(clipSettings('x',50,true,b).normal[0],-1);
assert.throws(()=>clipSettings('w',20,false,b));assert.throws(()=>clipSettings('x',101,false,b));assert.throws(()=>clipSettings('x','',false,b));assert.throws(()=>clipSettings('x',50,'false',b));assert.throws(()=>clipSettings('x',50,false,{min:[2,0,0],max:[1,0,0]}));assert.throws(()=>clipSettings('x',50,false,{min:[NaN,0,0],max:[1,0,0]}));assert.equal(appearance(a).color,'#ab12cd');assert.equal(appearance(a).roughness,.5);assert.throws(()=>appearance({...a,color:'red'}));assert.throws(()=>appearance({...a,metalness:2}));assert.throws(()=>appearance({...a,roughness:''}));assert.throws(()=>appearance({...a,wireframe:'true'}));
console.log('Sculta viewer: 17 assertions passed');
