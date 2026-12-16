import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pages,routePath} from '../cloudflare-rh/public/open-math-pages.js';
import {searchEntries,isSearchableHref} from '../cloudflare-rh/public/rh-unified-search.js';
import {INTEGRATED_TOOLS,toolHref} from './rhmath-research-compute.mjs';
import {generateHub} from './rhmath-research-hub.mjs';
import {researchEntry,researchSearchOptions,RESEARCH_PRESETS} from '../cloudflare-rh/src/latex-research-console.js';
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));const catalog=read('./rhmath-lab-catalog.json'),disc=read('./rhmath-research-disciplines.json'),recipes=read('./rhmath-scientific-recipes.json');const html=generateHub(catalog,disc,recipes,RESEARCH_PRESETS);
assert.equal(html,readFileSync(new URL('../cloudflare-rh/public/research-hub.html',import.meta.url),'utf8'));assert.deepEqual(html.match(/<script\b[^>]*>[^<]*<\/script>/gi),['<script type="module" src="/rh-unified-search.js"></script>']);
for(const p of catalog){assert.ok(html.includes('?rhMethod='+encodeURIComponent(p.job.operation)+'#rhResearchConsole'));assert.equal(researchEntry('?rhMethod='+p.job.operation).method,p.job.operation)}
for(const d of new Set(Object.values(disc))){assert.ok(html.includes('?rhDiscipline='+encodeURIComponent(d)+'#rhResearchConsole'));assert.equal(researchEntry('?rhDiscipline='+encodeURIComponent(d)).filter,d);assert.equal(researchSearchOptions(d).filter(x=>x.value.startsWith('external:')).length,catalog.filter(p=>disc[p.job.operation]===d).length)}
for(const r of recipes){assert.ok(html.includes('?rhRecipe='+encodeURIComponent(r.id)+'#rhResearchConsole'));assert.equal(researchEntry('?rhRecipe='+r.id).recipe,r.id)}
for(const [i,p] of RESEARCH_PRESETS.entries()){if(p.op==='external_engine_job')continue;assert.ok(html.includes('?rhLocal='+encodeURIComponent(p.op)+'#rhResearchConsole'));assert.equal(researchEntry('?rhLocal='+p.op).local,String(i))}
assert.equal(researchEntry('?rhLocal=evil').local,undefined);assert.equal(researchEntry('?rhMethod=evil').method,null);assert.equal(researchEntry('?rhView=plan').plan,true);console.log('科研中心全目录及深链接回归通过');

for(const key of Object.keys(pages))assert.ok(html.includes('href="'+routePath(key)+'"'));
assert.ok(html.includes('href="/latex.html#rhPublication"'));
const stablePlatformRoutes=['/sculta/','/disk-time-machine/','/research-projects.html','/exam/','/exam-live/','/exam-ai/','/toolbox/','/toolbox/mdnice.html','/toolbox/media-subtitles.html','/toolbox/media-local.html','/toolbox/media.html','/network-lab.html','/pdf-collector/','/open-math/problems/','/latex.html#rhMathConsole','/research-compute.html#rhResearchConsole'];
for(const route of stablePlatformRoutes)assert.ok(html.includes('href="'+route+'"'),'Missing platform route: '+route);
assert.ok(readFileSync(new URL('../cloudflare-rh/public/latex.html',import.meta.url),'utf8').includes('id="rhPublication"'));
const entries=[{href:'/a',name:'LaTeX 出版',context:'数学'}, {href:'/a',name:'LaTeX 出版',context:'重复'},{href:'/b',name:'实验分析',context:'LaTeX 数学'}];
assert.deepEqual(searchEntries(entries,'ＬａＴｅＸ 数学').rows.map(x=>x.href),['/a','/b']);
assert.equal(searchEntries(entries,'latex',1).total,2);
assert.equal(searchEntries(entries,'   ').total,0);
assert.equal(searchEntries(entries,'无匹配').total,0);
console.log('统一平台开放数学路由、单一受限脚本、检索排序与去重通过');

for(const omitted of INTEGRATED_TOOLS){
 const tools=INTEGRATED_TOOLS.map(tool=>tool===omitted?{...tool,enabled:false}:tool);
 const disabled=generateHub(catalog,disc,recipes,RESEARCH_PRESETS,tools);
 for(const route of stablePlatformRoutes)assert.ok(disabled.includes('href="'+route+'"'),'Optional module removal broke platform route: '+route);
 assert.ok(!disabled.includes('href="/latex.html#'+omitted.root+'"'));
 assert.ok(disabled.includes('href="'+toolHref(omitted,false)+'"'));
 for(const tool of tools.filter(tool=>tool.enabled!==false))assert.ok(disabled.includes('href="'+toolHref(tool)+'"'));
 for(const p of catalog)assert.ok(disabled.includes('?rhMethod='+encodeURIComponent(p.job.operation)+'#rhResearchConsole'));
 for(const p of RESEARCH_PRESETS.filter(p=>p.op!=='external_engine_job'))assert.ok(disabled.includes('?rhLocal='+encodeURIComponent(p.op)+'#rhResearchConsole'));
 for(const r of recipes)assert.ok(disabled.includes('?rhRecipe='+encodeURIComponent(r.id)+'#rhResearchConsole'));
}
console.log('可选模块停用时目录自动回落独立入口，所有科研深链接保留');

// 同一入口的不同导航别名应选择最佳命中，不被先出现的较弱匹配遮蔽。
const aliases=[{"href":"/a","name":"综合工作台","context":"LaTeX 数学"},{"href":"/a","name":"LaTeX 数学","context":"专业出版"},{"href":"/b","name":"LaTeX","context":"数学"}];
assert.equal(searchEntries(aliases,'ＬａＴｅＸ 数学').rows[0].name,'LaTeX 数学');
assert.equal(searchEntries(aliases,'LaTeX 数学').total,2);
assert.equal(searchEntries([...aliases].reverse(),'LaTeX 数学').rows[0].name,'LaTeX 数学');
assert.equal(searchEntries(aliases,'专业出版').rows[0].href,'/a');
assert.equal(searchEntries(aliases,'latex latex 数学').rows[0].rank,0);
assert.equal(searchEntries([null,{href:'/bad',name:2},...aliases],'latex',NaN).total,2);
assert.equal(searchEntries(aliases,'latex',0).rows.length,1);
const origin='https://rhmath.pages.dev';
for(const href of ['/latex.html#rhEditor','/research-compute.html?rhMethod=a#rhResearchConsole','http://127.0.0.1:8765/'])assert.equal(isSearchableHref(href,origin),true,href);
for(const href of [null,'https://example.org/','//example.org/','/\\example.org/','/\t/example.org/','javascript:alert(1)','http://127.0.0.1:8765/extra'])assert.equal(isSearchableHref(href,origin),false,String(href));
console.log('统一入口别名排名、去重与链接安全回归通过');

 // Desktop download entry must stay separate from browser-executed tools.
 const publicFile=name=>readFileSync(new URL('../cloudflare-rh/public/'+name,import.meta.url),'utf8');
 const diskRoute='/disk-time-machine/';
 for(const name of ['index.html','research-hub.html','toolbox/index.html']) {
   const page=publicFile(name);
   assert.equal(page.split('href="'+diskRoute+'"').length,2,'Missing or duplicate desktop route: '+name);
   assert.ok(page.includes('磁盘时光机')&&page.includes('预览版'));
 }
 const diskPage=publicFile('disk-time-machine/index.html');
 assert.ok(diskPage.includes('href="/"')&&diskPage.includes('href="./acceptance.html"')&&diskPage.includes('href="./style.css"'));
 assert.ok(diskPage.includes('RC13 Windows 预览版')&&diskPage.includes('未签名')&&diskPage.includes('不自动删除'));
 assert.ok(diskPage.includes('/actions/runs/48789563909/artifacts/16525095519'));
 assert.ok(diskPage.includes('0182d39a92fb2f51a58ff214987b5d9c2707631ef4b190e11c9dbbf48afc0f57'));
 assert.ok(diskPage.includes('72d6ab769dbd558063a1b990bde2e0e7c1e142f45c16b6ca933fa81502f99b88')&&diskPage.includes('公开 Release 尚未发布')&&diskPage.includes('内层文件'));
 assert.ok(!/<script\b|<iframe\b|<form\b/i.test(diskPage),'Download page must not execute or upload files');
 assert.ok(publicFile('disk-time-machine/acceptance.html').includes('href="./index.html"'));
 assert.ok(publicFile('disk-time-machine/style.css').includes('overflow-wrap:anywhere'));
 assert.equal(searchEntries([{name:'磁盘时光机（Windows 预览版）',href:diskRoute,context:'快捷入口'}],'磁盘 Windows').rows[0].href,diskRoute);
 console.log('磁盘时光机独立下载路由、首页检索及候选版安全说明通过');
