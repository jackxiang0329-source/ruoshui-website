import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-data-qc.js',import.meta.url),'utf8'),context);
const inspect=(h,r,c)=>JSON.parse(JSON.stringify(context.RHMathDataQC.inspect(h,r,c)));
const h=['x','y','id'],rows=[['1','2','a'],['2','','b'],['3','6','c'],['3','6','c'],['4','8','d']];
const options=(extra={})=>({columns:['x','y'],missing:'reject',duplicates:'keep',scale:'none',...extra});
test('default blocks missing without altering inputs',()=>{const old=JSON.stringify(rows);const r=inspect(h,rows,options());assert.equal(r.status,'blocked');assert.equal(r.profiles[1].missing,1);assert.deepEqual(r.duplicateRows,[4]);assert.equal(r.data,null);assert.equal(JSON.stringify(rows),old)});
test('explicit median and exact duplicate handling preserve source row numbers',()=>{const r=inspect(h,rows,options({missing:'median',duplicates:'drop'}));assert.equal(r.status,'ready');assert.deepEqual(r.data,[[1,2],[2,6],[3,6],[4,8]]);assert.deepEqual(r.retainedRows,[1,2,3,5]);assert.deepEqual(r.droppedRows,[4]);assert.deepEqual(r.imputed,[{row:2,column:'y'}])});
test('drop missing and select subset',()=>{const r=inspect(h,rows,options({missing:'drop',duplicates:'drop'}));assert.deepEqual(r.retainedRows,[1,3,5]);assert.deepEqual(r.droppedRows,[2,4]);assert.deepEqual(r.data,[[1,2],[3,6],[4,8]]);assert.equal(inspect(h,rows,options({columns:['x']})).status,'ready')});
test('sample standardization and constant rejection',()=>{const r=inspect(['x'],[['1'],['2'],['3']],options({columns:['x'],scale:'zscore'}));assert.deepEqual(r.data,[[-1],[0],[1]]);assert.deepEqual(r.scaling,[{name:'x',mean:2,sd:1}]);assert.equal(inspect(['x'],[['2'],['2']],options({columns:['x'],scale:'zscore'})).status,'blocked')});
test('invalid tokens never imputed; explicit IQR flags without automatic deletion',()=>{const r=inspect(['x'],[['1'],['NA'],['2']],options({columns:['x'],missing:'median'}));assert.equal(r.status,'blocked');assert.equal(r.profiles[0].invalid,1);const t=inspect(['x'],[['1'],['2'],['3'],['4'],['100']],options({columns:['x']}));assert.deepEqual(t.profiles[0].outlierRows,[5]);assert.equal(t.data.length,5)});
test('bounds and schemas',()=>{assert.throws(()=>inspect(h,rows,options({columns:['x','x']})));assert.throws(()=>inspect(h,rows,options({scale:'bad'})));assert.throws(()=>inspect(h,[['1']],options()));assert.equal(inspect(['x'],Array.from({length:4097},()=>['1']),options({columns:['x']})).status,'blocked');assert.equal(inspect(['x'],[['']],options({columns:['x'],missing:'median'})).status,'blocked')});

test('real exchange parser to QC matrix mapping',()=>{
 vm.runInContext(readFileSync(new URL('./rhmath-exchange.js',import.meta.url),'utf8'),context);
 const e=context.RHMathExchange;
 const input='\uFEFF"a,b",y,id\r\n1,2,"a\r\nb"\r\n2,,c\r\n3,6,d\r\n3,6,d\r\n4,8,e\r\n';
 const parsed=e.parseText('demo.csv',input),table=e.parseTable(parsed.options[0].value,',');
 const result=inspect(table.headers,table.rows,options({columns:['a,b','y'],missing:'median',duplicates:'drop'}));
 assert.deepEqual(result.data,[[1,2],[2,6],[3,6],[4,8]]);assert.deepEqual(result.retainedRows,[1,2,3,5]);assert.equal(e.fits([[0,0]],result.data),true);
});
