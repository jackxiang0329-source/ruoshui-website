import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateCompute,generateUnifiedWorkbench,INTEGRATED_TOOLS} from './rhmath-research-compute.mjs';
import {importScientificProject} from '../cloudflare-rh/src/latex-research-project.js';
import {EXTERNAL_ENGINE_PRESETS,EXTERNAL_SCIENTIFIC_RECIPES} from '../cloudflare-rh/src/latex-research-external.js';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');const html=generateCompute(read('../cloudflare-rh/public/latex.html'));assert.equal(html,read('../cloudflare-rh/public/research-compute.html'));assert.ok(!html.includes('src="/static/latex/workbench.js"'));assert.ok(html.includes('src="/static/latex/research-console.js"'));assert.ok(html.includes('data-research="project-import"'));
for(const p of EXTERNAL_ENGINE_PRESETS){const result=importScientificProject(JSON.stringify(p.job),EXTERNAL_ENGINE_PRESETS);assert.deepEqual(result.jobs,[p.job])}for(const r of EXTERNAL_SCIENTIFIC_RECIPES)assert.deepEqual(importScientificProject(JSON.stringify(r.project),EXTERNAL_ENGINE_PRESETS),r.project);
for(const raw of ['{}','null','[]','{','x'.repeat(1100001),JSON.stringify({...EXTERNAL_ENGINE_PRESETS[0].job,operation:'unknown'})])assert.throws(()=>importScientificProject(raw,EXTERNAL_ENGINE_PRESETS));console.log('独立科研页、全目录清单导入及拒绝路径通过');

// 保留原六模块全部断言，合并到同一测试进程。
{
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('cloudflare-rh/public/latex.html');
assert.equal(generateUnifiedWorkbench(html,Object.fromEntries(INTEGRATED_TOOLS.map(({kind})=>[kind,read('cloudflare-rh/public/research-'+kind+'.html')]))),html,'一体化模块必须由唯一来源生成');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'工作台 DOM 标识不得重复');
for(const id of ['rhResearchConsole','rhMathConsole','rhPublication','rhEditor','rhEvidence','rhMeasurement']){
 assert.ok(ids.includes(id));assert.ok(html.includes('href="#'+id+'"'));
}
for(const [kind,root,prefix,title] of [['review','rhEvidence','rhEvidence-','文献综述与证据工作台'],['measurement','rhMeasurement','rhMeasurement-','科研测量与量纲']]){
 const standalone=read('cloudflare-rh/public/research-'+kind+'.html');
 const start=standalone.indexOf('<section>'),end=standalone.indexOf('<script ',start);
 assert.ok(start>=0&&end>start);
 const body=standalone.slice(start,end).replace(/\b(id|for)="([^"]+)"/g,(_,a,b)=>a+'="'+prefix+b+'"').replaceAll('<section>','<section class="panel" style="margin-top:12px">');
 assert.ok(html.includes(body),'内嵌模块必须与独立工具同步：'+kind);
 for(const id of [...body.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]))assert.ok(ids.includes(id)&&id.startsWith(prefix));
 const script=read('cloudflare-rh/public/research-'+kind+'.js');
 assert.ok(script.includes("document.getElementById('"+root+"')"));
 assert.ok(script.includes('document.getElementById(prefix+id)'));
 assert.ok(html.includes('<script src="/research-'+kind+'-core.js" defer></script>'));
 assert.ok(html.includes('<script src="/research-'+kind+'.js" defer></script>'));
}
assert.equal(generateCompute(html),read('cloudflare-rh/public/research-compute.html'));
console.log('六大模块同页、独立页面同步、DOM 标识隔离及科研生成器一致性通过');

}
