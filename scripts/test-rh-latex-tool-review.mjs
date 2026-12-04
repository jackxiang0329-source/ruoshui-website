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
