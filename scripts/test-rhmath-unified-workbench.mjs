import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateCompute} from './rhmath-research-compute.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('cloudflare-rh/public/latex.html');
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
