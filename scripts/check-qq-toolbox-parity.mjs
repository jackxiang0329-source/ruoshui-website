// The reference catalog is a stable baseline, not a claim of parity.
// --release is intentionally blocking until every item has independently reviewed evidence.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=await readFile(new URL('../docs/rhmath-toolbox-coverage.zh-CN.md',import.meta.url),'utf8');
const categories=new Map([['图片',52],['PDF',19],['数据换算',13],['生活娱乐',26],['教育',16],['文本',7],['文档',9],['开发',20],['视频',2]]);
const unique=new Map();let category='';
for(const line of source.split('\n')){
 if(line.startsWith('## '))category=line.slice(3).trim();
 if(!categories.has(category))continue;
 const p=line.split('|').map(s=>s.trim());
 if(p.length!==5||!/^(缺失|部分|已有对应实现|候选|完整验收)/.test(p[2]))continue;
 const k=category+':'+p[1];
 if(unique.has(k)){assert.equal(p[2],unique.get(k).status,'重复条目状态不一致：'+k);continue}
 unique.set(k,{category,name:p[1],status:p[2],detail:p[3]});
}
assert.equal(unique.size,164);
for(const [c,n] of categories)assert.equal([...unique.values()].filter(r=>r.category===c).length,n,c);
const rows=[...unique.values()],missing=rows.filter(r=>r.status==='缺失'),partial=rows.filter(r=>/^(部分|候选)/.test(r.status)),existing=rows.filter(r=>r.status.startsWith('已有对应实现')),complete=rows.filter(r=>r.status.startsWith('完整验收'));
assert.equal(missing.length+partial.length+existing.length+complete.length,164);
for(const r of complete)assert.match(r.detail,/验收证据：https:\/\/github\.com\/jackxiang0329-source\/ruoshui-website\/actions\/runs\/\d+/,r.name);
console.log(JSON.stringify({reference:164,missing:missing.length,partial:partial.length,existing:existing.length,complete:complete.length,missingNames:missing.map(r=>r.category+':'+r.name)},null,2));
if(process.argv.includes('--release')){
 assert.equal(complete.length,164,'完整复现发布门禁：每项均须具备独立验收证据；既有对应、部分、候选均不算完整');
 throw Error('插件专区独立清单及实际部署验收尚未完成；禁止标记完整复现');
}
