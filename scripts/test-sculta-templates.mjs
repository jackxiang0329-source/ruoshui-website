import assert from 'node:assert/strict';
import {templateScript} from '../cloudflare-rh/public/sculta/templates.mjs';
import {imageParts,imageMime} from '../cloudflare-rh/public/sculta/image-core.mjs';
assert.ok(templateScript('ellipsoid',{a:4,b:5,c:6}).includes('scale(4, 5, 6)'));
for(const [kind,count] of [['fcc',15],['bcc',10],['sc',9],['water',4]])assert.equal(templateScript(kind,{a:40}).split('\n').length,count);
assert.throws(()=>templateScript('torus',{a:3,b:3}));assert.throws(()=>templateScript('sphere',{a:'1); evil('}));assert.throws(()=>templateScript('sphere',{a:''}));assert.throws(()=>templateScript('cone',{a:1,b:Infinity}));assert.throws(()=>templateScript('bad',{}));
assert.equal(imageMime(new Uint8Array([137,80,78,71,13,10,26,10])),'image/png');assert.equal(imageMime(new Uint8Array([255,216,255])),'image/jpeg');assert.throws(()=>imageMime(new Uint8Array([1,2,3])));assert.equal(imageParts(['data:image/png;base64,AAAA']).length,1);assert.throws(()=>imageParts(['data:image/svg+xml;base64,AAAA']));assert.throws(()=>imageParts(['a','b','c']));
console.log('Sculta 16 template and image boundary assertions passed');
