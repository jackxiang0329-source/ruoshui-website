import assert from 'node:assert/strict';
import {TOOLS,execute} from '../cloudflare-rh/public/toolbox/toolbox-core.js';
assert.equal(new Set(TOOLS.map(t=>t.id)).size,TOOLS.length);
const tests=[
 ['rmb-uppercase',['10001.05'],'壹万零壹元零伍分'],['rmb-uppercase',['0'],'零元整'],['rmb-uppercase',['100000001'],'壹亿零壹元整'],['weekday',['2024-02-29'],'星期四'],
 ['temperature',['32','F','C'],'0'],['length',['1','mi','m'],'1609.344'],['bytes',['1','GiB','MiB'],'1024'],
 ['radix',['FF','16','2'],'11111111'],['timestamp',['0','s'],'1970-01-01T00:00:00.000Z'],
 ['date-diff',['2024-02-28','2024-03-01'],'2'],['date-add',['2024-02-28','1'],'2024-02-29'],
 ['dedupe',['a\nb\na'],'a\nb'],['base64-encode',['你好'],'5L2g5aW9'],['base64-decode',['5L2g5aW9'],'你好'],
 ['url-encode',['你好'],'%E4%BD%A0%E5%A5%BD'],['url-decode',['%E4%BD%A0%E5%A5%BD'],'你好'],
 ['unicode-decode',['\\u4e2d\\u6587'],'中文'],['unicode-encode',['😀'],'\\ud83d\\ude00'],
 ['sha256',['abc'],'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
 ['choose',['唯一'],'唯一']
];
for(const [id,args,expected] of tests)assert.equal(await execute(id,args),expected,id);
assert.equal(JSON.parse(await execute('mortgage',['1200','12','0'])).monthly,100);
assert.equal(JSON.parse(await execute('mortgage-principal',['1200','12','12'])).interest,78);
assert.equal(JSON.parse(await execute('social-contribution',['10000','10000','15','25'])).personal,1500);
assert.equal(JSON.parse(await execute('partition-plan',['500','100,200'])).remainingGiB,200);
await assert.rejects(execute('partition-plan',['100','90,20']));
assert.deepEqual(JSON.parse(await execute('json-diff',['{"a":1}','{"a":2}'])),[{op:'replace',path:'/a',value:2}]);
for(const [id,args] of [['radix',['2','2','10']],['temperature',['-1','K','C']],['date-diff',['2024-02-30','2024-03-01']],['json-format',['{']],['password',['1']]])await assert.rejects(execute(id,args));
for(const t of TOOLS)assert.ok((await execute(t.id,t.inputs.map(f=>f.value))).length,t.id);
assert.match(await execute('password',['32']),/^[A-Za-z0-9!@#$%^&*_\-=+]{32}$/);
assert.match(await execute('uuid',['1']),/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
console.log(TOOLS.length+' local tools: defaults executed, reference and rejection checks passed');
