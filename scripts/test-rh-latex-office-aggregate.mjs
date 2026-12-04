import assert from 'node:assert/strict';
import {test} from 'node:test';
import {officeNumericAggregate as aggregate,researchRows} from '../cloudflare-rh/src/latex-ai-office-statistics.js';
import {planNativePivots,nativePivotParts} from '../cloudflare-rh/src/latex-ai-office-pivot.js';
const a=2**39,h=2**-13,u=2**-15;
const raw=[a,u,-a];
const pivot=(rows,aggregation)=>{const sheets=[{name:'Data',rows:[['组别','数值'],...rows]}];return planNativePivots(sheets,sheets,[{source:'Data',name:'Pivot',row:1,value:2,aggregation}]).pivots[0]};
test('公式 SUM 保留混合符号消减中的小量',()=>assert.equal(aggregate('SUM',raw),u));
test('公式 AVERAGE 保留小量',()=>assert.equal(aggregate('AVERAGE',raw),u/3));
test('公式 VAR 与科研统计方差一致',()=>{
 const xs=[a,a+h],r=researchRows([['x'],...xs.map(x=>[x])],{kind:'summary',columns:[1]});
 assert.equal(aggregate('VAR',xs),h*h/2);assert.equal(aggregate('VAR',xs),r[1][3]);
});
test('公式 STDEV 使用稳定样本方差',()=>assert.equal(aggregate('STDEV',[a,a+h]),Math.sqrt(h*h/2)));
test('公式非恒定极小样本不输出假零方差',()=>assert.throws(()=>aggregate('VAR',[2**-600,2**-599]),/浮点表示范围/));
test('公式恒定极小样本方差为零',()=>assert.equal(aggregate('VAR',[2**-600,2**-600]),0));
test('普通公式及空范围语义保持兼容',()=>{
 const expected={SUM:12,AVERAGE:4,COUNT:3,MIN:2,MAX:6,PRODUCT:48,MEDIAN:4,VAR:4,STDEV:2};
 for(const [kind,value] of Object.entries(expected))assert.equal(aggregate(kind,[2,4,6]),value);
 for(const kind of ['SUM','COUNT','MIN','MAX','PRODUCT'])assert.equal(aggregate(kind,[]),0);
 for(const kind of ['AVERAGE','MEDIAN','VAR','STDEV'])assert.throws(()=>aggregate(kind,[]));
});
test('中位数不修改来源数组且避免加法溢出',()=>{
 const values=[6,2,4,8];assert.equal(aggregate('MEDIAN',values),5);assert.deepEqual(values,[6,2,4,8]);assert.equal(aggregate('MEDIAN',[1e308,1e308]),1e308);
});
test('拒绝非法数值和非白名单公式',()=>{
 for(const xs of [[NaN],[Infinity],['2'],[null],Array(1)])assert.throws(()=>aggregate('SUM',xs));
 assert.throws(()=>aggregate('WEBSERVICE',[1]));assert.throws(()=>aggregate('PRODUCT',[1e308,1e308]));
});
test('透视表分组与总计保留消减小量',()=>{
 const p=pivot(raw.map(x=>['A',x]),'sum');assert.equal(p.result[1][1],u);assert.equal(p.result.at(-1)[1],u);
});
test('透视表均值与分组统计一致',()=>{
 const rows=raw.map(x=>['A',x]),p=pivot(rows,'mean');const r=researchRows([['g','x'],...rows],{kind:'group',groups:[1],value:2,aggregation:'mean'});
 assert.equal(p.result[1][1],u/3);assert.equal(p.result[1][1],r[1][2]);
});
test('透视总计基于原始数据而非分组结果的均值',()=>{
 const p=pivot([['A',2],['A',4],['B',9]],'mean');assert.deepEqual(p.result.slice(1),[['A',3],['B',9],['总计',5]]);
});
test('原生透视计数及 XML 缓存保留原始数据',()=>{
 const p=pivot(raw.map(x=>['A',x]),'count');assert.equal(p.result[1][1],3);assert.equal(p.result.at(-1)[1],3);
 const parts=nativePivotParts(p,2,'rId4').files;assert.match(parts['xl/pivotCache/pivotCacheRecords1.xml'],/count="3"/);assert.ok(parts['xl/pivotCache/pivotCacheDefinition1.xml'].includes('v="'+u+'"'));
});
