import assert from 'node:assert/strict';
import {parseScript,messages,canRepair} from '../cloudflare-rh/public/sculta/ai-core.mjs';
const script='part = box(1, 2, 3)';
assert.equal(parseScript(script),script);
assert.equal(parseScript('\x60\x60\x60sculta\n'+script+'\n\x60\x60\x60'),script);
assert.throws(()=>parseScript(''));
assert.throws(()=>parseScript('x'.repeat(16385)));
assert.throws(()=>parseScript('before \x60\x60\x60\n'+script));
const rows=messages({task:'做一个盒子',spec:'box(x,y,z)',prior:script,error:'bad dimension'});
assert.equal(rows.length,2);assert.equal(JSON.parse(rows[1].content).prior,script);
assert.throws(()=>messages({task:'',spec:'x'}));
assert.equal(canRepair({kind:'model',message:'invalid syntax'}),true);
assert.equal(canRepair({kind:'model',message:'WebAssembly out of memory'}),false);
assert.equal(canRepair({kind:'engine',message:'invalid'}),false);
console.log('Sculta AI script boundary and repair policy: 10 assertions passed');

const vision=messages({task:'参考照片建模',spec:'box(x,y,z)',images:['data:image/png;base64,AAAA']});assert.equal(vision[1].content[1].type,'image_url');assert.throws(()=>messages({task:'x',spec:'y',images:['data:image/svg+xml;base64,AAAA']}));
