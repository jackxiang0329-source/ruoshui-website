import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const c=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-archive-wire.js',import.meta.url),'utf8'),c);const a=c.RHMathArchiveWire;
test('preserve raw numeric lexemes and all original metadata',()=>{
 const raw='{"payload":{"integer":9007199254740993,"decimal":1.0,"signedZero":-0.0,"tiny":1e-9},"title":"科研"}';
 assert.notEqual(JSON.stringify(JSON.parse(raw)),raw);
 for(const action of ['import','bundle-preview','bundle-import']){
  const body=a.wrap(action,raw);
  assert.ok(body.includes(raw));assert.equal(JSON.parse(body).action,action);
 }
});
test('reject invalid JSON, unsupported actions and non-object bodies',()=>{
 for(const raw of ['[]','null','{},"action":"remove"','"text"'])assert.throws(()=>a.wrap('bundle-import',raw));
 assert.throws(()=>a.wrap('remove','{}'));assert.throws(()=>a.wrap('import',' '.repeat(5000001)));
});
