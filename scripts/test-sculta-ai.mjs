import assert from 'node:assert/strict';
import {parseScript,messages,canRepair,generateVerified} from '../cloudflare-rh/public/sculta/ai-core.mjs';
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

async function testRepair(assert){
 const good='part = box(1,2,3)', prior='old = box(2,2,2)';
 const live=()=>new AbortController().signal;
 let calls=[],views=0,repairs=[];
 let result=await generateVerified({signal:live(),repair:true,prior,request:async arg=>{calls.push(arg);return arg.attempt?good:'\u0000bad'},preview:async()=>{views++;return 'preview'},onRepair:k=>repairs.push(k)});
 assert.equal(result.code,good);assert.equal(result.attempts,2);assert.equal(calls.length,2);assert.equal(calls[1].prior,prior);assert.ok(calls[1].error.includes('格式'));assert.equal(views,1);assert.deepEqual(repairs,['format']);
 calls=[];views=0;
 result=await generateVerified({signal:live(),repair:true,request:async arg=>{calls.push(arg);return good},preview:async()=>{if(++views===1)throw Object.assign(Error('bad dimension'),{kind:'model'});return 7}});
 assert.equal(result.data,7);assert.equal(calls[1].prior,good);assert.equal(calls[1].error,'bad dimension');
 for(const error of [Error('network'),Object.assign(Error('WASM unavailable'),{kind:'engine'}),Object.assign(Error('WebAssembly out of memory'),{kind:'model'})]){
  let count=0;
  await assert.rejects(()=>generateVerified({signal:live(),repair:true,request:async()=>{count++;if(error.message==='network')throw error;return good},preview:async()=>{throw error}}));
  assert.equal(count,1);
 }
 let count=0;
 await assert.rejects(()=>generateVerified({signal:live(),repair:true,request:async()=>{count++;return ''},preview:async()=>{throw Error('unexpected')}}));assert.equal(count,2);
 count=0;await assert.rejects(()=>generateVerified({signal:live(),repair:false,request:async()=>{count++;return ''},preview:async()=>{throw Error('unexpected')}}));assert.equal(count,1);
 const ctrl=new AbortController();count=0;
 await assert.rejects(()=>generateVerified({signal:ctrl.signal,repair:true,request:async()=>{count++;ctrl.abort(Error('cancel'));return good},preview:async()=>{throw Error('unexpected')}}));assert.equal(count,1);
}

await testRepair(assert);
console.log('Sculta bounded repair: 22 additional assertions passed');
