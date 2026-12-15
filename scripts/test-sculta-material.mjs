import assert from 'node:assert/strict';
import {materialStatement,unchangedGeometry} from '../cloudflare-rh/public/sculta/material-core.mjs';
const raw={"color":"#ff8000","metallic":"0.7","roughness":0.2},names=["a","b"],one={"name":"a","vertices":8,"triangles":12,"watertight":true,"volume":6000,"size":[10,20,30]},two={...one,name:'b'};
assert.equal(materialStatement('a',raw,names),'a = a | mat("ruoshui_a", color=(1, 0.50196078, 0), metallic=0.7, roughness=0.2)');
assert.ok(materialStatement('b',{color:'#000000',metallic:0,roughness:1},names).includes('color=(0, 0, 0)'));
assert.throws(()=>materialStatement('a);evil(',raw,names));assert.throws(()=>materialStatement('c',raw,names));assert.throws(()=>materialStatement('a',{...raw,color:'red'},names));assert.throws(()=>materialStatement('a',{...raw,metallic:1.1},names));assert.throws(()=>materialStatement('a',{...raw,roughness:''},names));assert.throws(()=>materialStatement('a',{...raw,roughness:NaN},names));
assert.ok(unchangedGeometry([one,two],[two,one]));assert.ok(!unchangedGeometry([one],[two]));assert.ok(!unchangedGeometry([one],[{...one,volume:6001}]));assert.ok(!unchangedGeometry([one],[{...one,size:[10,20,31]}]));assert.ok(!unchangedGeometry([one],[{...one,watertight:false}]));assert.ok(!unchangedGeometry([one],[{...one,triangles:13}]));assert.ok(!unchangedGeometry([one,two],[one,one]));assert.ok(!unchangedGeometry([],[]));assert.ok(!unchangedGeometry([one],[{...one,volume:NaN}]));
console.log('Sculta permanent material: 17 assertions passed');
