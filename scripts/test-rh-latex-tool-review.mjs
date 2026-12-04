import assert from 'node:assert/strict';
import {test} from 'node:test';
import {toolReviewReasons} from '../cloudflare-rh/src/latex-ai-tool-review.js';
const cases=[
 ['无计算任务',undefined,[]],
 ['空计划',{planning:'empty'},[]],
 ['成功且一致',{planning:'completed',numericConsistent:3},[]],
 ['计划无效',{planning:'invalid'},['tool-planning-invalid']],
 ['失败',{failed:2},['tool-failed']],
 ['未解决',{unresolved:1},['tool-unresolved']],
 ['独立核验不一致，即使没有失败标记',{failed:0,numericInconsistent:1},['numeric-inconsistent']],
 ['独立核验缺失，即使计算成功',{numericConsistent:2,numericNotChecked:1},['numeric-not-checked']],
 ['多项原因保留顺序',{planning:'invalid',failed:1,unresolved:1,numericInconsistent:1,numericNotChecked:1},['tool-planning-invalid','tool-failed','tool-unresolved','numeric-inconsistent','numeric-not-checked']],
 ['零计数和非法计数不冒充真实计数',{failed:0,unresolved:-1,numericInconsistent:'1',numericNotChecked:1.5},[]]
];
for(const [name,tools,reasons] of cases)test(name,()=>assert.deepEqual(toolReviewReasons(tools),reasons));

import {summarizeVisualEvidence} from '../cloudflare-rh/src/latex-ai-visual-coverage.js';
const audit={totalPages:2,checkedPages:2};
const ok=page=>({page,status:'ok',note:'private note'});
const visual=rows=>({totalPages:2,rows});
test('视觉未请求且无报告，不额外标记',()=>assert.deepEqual(summarizeVisualEvidence(audit,null),{manifest:{status:'not-completed'},reasons:[]}));
test('视觉已请求但无报告，必须复核',()=>assert.deepEqual(summarizeVisualEvidence(audit,null,true).reasons,['visual-incomplete']));
test('单页抽查正常不能视为全页通过',()=>{
 const r=summarizeVisualEvidence(audit,visual([ok(1)]),true);
 assert.deepEqual(r.reasons,['visual-sampled']);assert.equal(r.manifest.coverage,'partial');assert.equal(r.manifest.checkedPages,1);
 assert.equal(JSON.stringify(r).includes('private note'),false);
});
test('全页正常仅说明视觉覆盖完整',()=>{
 const r=summarizeVisualEvidence(audit,visual([ok(2),ok(1)]),true);
 assert.deepEqual(r.reasons,[]);assert.equal(r.manifest.coverage,'complete');assert.equal(r.manifest.checkedPages,2);
});
test('抽样异常同时记录覆盖不足和视觉复核',()=>assert.deepEqual(summarizeVisualEvidence(audit,visual([{page:1,status:'review'}])).reasons,['visual-sampled','visual-review']));
test('完整覆盖仍可能存在不确定项',()=>assert.deepEqual(summarizeVisualEvidence(audit,visual([ok(1),{page:2,status:'uncertain'}])).reasons,['visual-review']));
test('未知视觉状态降级为不确定，不泄露原始状态',()=>{
 const r=summarizeVisualEvidence(audit,visual([{page:1,status:'secret'},ok(2)]));
 assert.equal(r.manifest.pages[0].status,'uncertain');assert.deepEqual(r.reasons,['visual-review']);assert.equal(JSON.stringify(r).includes('secret'),false);
});
for(const [name,bad] of [['重复页',visual([ok(1),ok(1)])],['越界页',visual([ok(3)])],['错误页数',{totalPages:3,rows:[ok(1)]}],['空列表',visual([])],['非数组',visual({0:ok(1),length:1})],['空条目',visual([null])],['稀疏数组',visual(Array(1))]])test(name+'不生成虚假视觉清单',()=>assert.deepEqual(summarizeVisualEvidence(audit,bad,true),{manifest:{status:'not-completed'},reasons:['visual-incomplete']}));
test('结构页数无效时不接受视觉报告',()=>assert.deepEqual(summarizeVisualEvidence({totalPages:2,checkedPages:3},visual([ok(1)]),true).reasons,['visual-incomplete']));
