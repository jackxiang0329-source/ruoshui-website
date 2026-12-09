import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pages,routePath} from '../cloudflare-rh/public/open-math-pages.js';
import {searchEntries,createDirectoryIndex,isSearchableHref} from '../cloudflare-rh/public/rh-unified-search.js';
import {ALL_TOOLS,TOOL_CATEGORY_LABELS} from '../cloudflare-rh/public/toolbox/toolbox-catalog.js';
import {toolboxSearchEntries} from '../cloudflare-rh/public/toolbox/toolbox-navigation.js';
import {INTEGRATED_TOOLS,toolHref} from './rhmath-research-compute.mjs';
import {generateHub} from './rhmath-research-hub.mjs';
import {PLATFORM_CARDS,PLATFORM_REQUIRED_ROUTES,PLATFORM_AUXILIARY_FILES} from './rhmath-platform-registry.mjs';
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
assert.deepEqual(PLATFORM_REQUIRED_ROUTES,["/exam/","/exam-live/","/exam-ai/","/toolbox/","/research-projects.html","/pdf-collector/","/hosted-ai/","/toolbox/media.html","/toolbox/media-local.html","/toolbox/media-subtitles.html","/toolbox/mdnice.html"]);
assert.deepEqual(PLATFORM_AUXILIARY_FILES,["pdf-collector/index.html","pdf-collector/rhmath-pdf-collector.py","pdf-collector/START-RHMATH-PDF.cmd","hosted-ai/index.html","hosted-ai/app.mjs","hosted-ai/style.css","toolbox/media.html","toolbox/media.js","toolbox/media-queue.js","toolbox/media-local.html","toolbox/media-local.js","toolbox/media-local-core.js","toolbox/media-subtitles.html","toolbox/media-subtitles.js","toolbox/media-subtitles-core.js","toolbox/media-timeline.js","toolbox/media-timeline-core.js","toolbox/mdnice.html","toolbox/mdnice.js","toolbox/mdnice-core.js","toolbox/mdnice-config.json","toolbox/mdnice-library.js","toolbox/mdnice-formula.js"]);
assert.equal(PLATFORM_CARDS.length,9);
assert.equal(new Set(PLATFORM_CARDS.flatMap(card=>card.links.map(link=>link.href))).size,13);
for(const path of PLATFORM_AUXILIARY_FILES)assert.ok(readFileSync(new URL('../cloudflare-rh/public/'+path,import.meta.url)).length>0);
const stablePlatformRoutes=['/toolbox/mdnice.html','/toolbox/media.html','/toolbox/media-local.html','/toolbox/media-subtitles.html','/pdf-collector/','/hosted-ai/','/research-projects.html','/exam/','/exam-live/','/exam-ai/','/toolbox/','/open-math/problems/','/latex.html#rhMathConsole','/research-compute.html#rhResearchConsole'];
for(const route of stablePlatformRoutes)assert.ok(html.includes('href="'+route+'"'),'Missing platform route: '+route);
assert.ok(readFileSync(new URL('../cloudflare-rh/public/latex.html',import.meta.url),'utf8').includes('id="rhPublication"'));
const entries=[{href:'/a',name:'LaTeX 出版',context:'数学'}, {href:'/a',name:'LaTeX 出版',context:'重复'},{href:'/b',name:'实验分析',context:'LaTeX 数学'}];
assert.deepEqual(searchEntries(entries,'ＬａＴｅＸ 数学').rows.map(x=>x.href),['/a','/b']);
assert.equal(searchEntries(entries,'latex',1).total,2);
assert.equal(searchEntries(entries,'   ').total,0);
assert.equal(searchEntries(entries,'无匹配').total,0);
// Alternate labels for the same route are one result, with all aliases searchable.
const aliases=[{href:'/publish',name:'智能助手',context:'科研出版'},
 {href:'/publish',name:'LaTeX Office',context:'文档排版'},
 {href:'/other',name:'科研',context:'Office'},
 {href:'/exact',name:'Office',context:'文档排版'},
 {href:'/bad',name:null,context:'Office'}];
assert.deepEqual(searchEntries(aliases,'科研 ＬａＴｅＸ').rows.map(x=>x.href),['/publish']);
assert.equal(searchEntries(aliases,'Office').rows[0].href,'/exact');
assert.equal(searchEntries(aliases,'LaTeX').rows[0].name,'LaTeX Office');
assert.equal(searchEntries(aliases,'Office Office').total,3);
assert.equal(searchEntries(aliases,'Office',NaN).total,3);
assert.equal(searchEntries(aliases,'Office',1).rows.length,1);
const scoped=[{href:'/same',name:'科研',context:'工作台',description:'不确定度传播',scope:'platform'},
 {href:'/same',name:'Office',context:'研究任务',scope:'tasks'},
 {href:'/other',name:'统计',context:'研究任务',description:'不确定度传播',scope:'tasks'}];
assert.equal(searchEntries(scoped,'不确定度').total,2);
assert.deepEqual(searchEntries(scoped,'不确定度',60,'tasks').rows.map(x=>x.href),['/other']);
assert.deepEqual(searchEntries(scoped,'科研 Office').rows.map(x=>x.href),['/same']);
assert.equal(searchEntries(scoped,'科研 Office',60,'tasks').total,0);
for(const key of ['platform','tasks','local','discipline','workflow']){
 assert.ok(html.includes('id="rh-directory-'+key+'" data-search-scope="'+key+'"'));
 assert.ok(html.includes('href="#rh-directory-'+key+'"'));
 assert.ok(html.includes('value="'+key+'"'));
}
const toolboxEntries=toolboxSearchEntries(ALL_TOOLS,TOOL_CATEGORY_LABELS);
assert.equal(toolboxEntries.length,189);
assert.equal(new Set(toolboxEntries.map(t=>t.href)).size,189);
assert.ok(toolboxEntries.every(t=>Object.keys(t).sort().join(',')==='context,description,href,name,scope'));
assert.ok(html.includes('<option value="toolbox">通用工具箱</option>'));
assert.ok(searchEntries(toolboxEntries,'ＪＳＯＮ 格式化',60,'toolbox').rows.some(t=>t.href==='/toolbox/?tool=json-format'));
assert.equal(searchEntries(toolboxEntries,'JSON',60,'platform').total,0);
const index=createDirectoryIndex(toolboxEntries);
const allPages=[0,60,120,180].map(offset=>index.search('',60,'toolbox',offset));
assert.deepEqual(allPages.map(p=>p.rows.length),[60,60,60,9]);
assert.ok(allPages.every(p=>p.total===189));
assert.equal(new Set(allPages.flatMap(p=>p.rows.map(r=>r.href))).size,189);
assert.deepEqual(index.search('',60,'toolbox',-1),allPages[0]);
assert.deepEqual(index.search('',60,'toolbox',NaN),allPages[0]);
assert.equal(index.search('',60,'toolbox',200).rows.length,0);
assert.equal(index.search('',60).total,0);
assert.deepEqual(index.search('ＪＳＯＮ 格式化',60,'toolbox'),searchEntries(toolboxEntries,'ＪＳＯＮ 格式化',60,'toolbox'));
const mutable=[{href:'/a',name:'Old',context:'test',scope:'a'}],snapshot=createDirectoryIndex(mutable);
mutable[0].name='New';assert.equal(snapshot.search('Old').total,1);assert.equal(snapshot.search('New').total,0);
assert.ok(html.includes('id="rhUnifiedPager"')&&html.includes('id="rhUnifiedNext"'));
assert.throws(()=>toolboxSearchEntries([ALL_TOOLS[0],ALL_TOOLS[0]],TOOL_CATEGORY_LABELS));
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

const origin='https://rhmath.pages.dev';
for(const href of ['/latex.html#rhEditor','/research-compute.html?rhMethod=a#rhResearchConsole','http://127.0.0.1:8765/'])assert.equal(isSearchableHref(href,origin),true,href);
for(const href of [null,'https://example.org/','//example.org/','/\\example.org/','/\t/example.org/','javascript:alert(1)','http://127.0.0.1:8765/extra'])assert.equal(isSearchableHref(href,origin),false,String(href));


// 主分支 #58 回归：保留更完整的预索引与分页，并验证别名稳定排序。
{
 const mainAliases=[{href:'/a',name:'综合工作台',context:'LaTeX 数学'},{href:'/a',name:'LaTeX 数学',context:'专业出版'},{href:'/b',name:'LaTeX',context:'数学'}];
 assert.equal(searchEntries(mainAliases,'ＬａＴｅＸ 数学').rows[0].name,'LaTeX 数学');
 assert.equal(searchEntries(mainAliases,'LaTeX 数学').total,2);
 assert.equal(searchEntries([...mainAliases].reverse(),'LaTeX 数学').rows[0].name,'LaTeX 数学');
 assert.equal(searchEntries(mainAliases,'专业出版').rows[0].href,'/a');
 assert.equal(searchEntries(mainAliases,'latex latex 数学').rows[0].rank,0);
 assert.equal(searchEntries([null,{href:'/bad',name:2},...mainAliases],'latex',NaN).total,2);
 assert.equal(searchEntries(mainAliases,'latex',0).rows.length,1);
 const tied=[{href:'/same',name:'Zebra tool',context:'math'},{href:'/same',name:'Alpha tool',context:'math'}];
 assert.equal(searchEntries(tied,'math').rows[0].name,'Alpha tool');
 assert.equal(searchEntries([...tied].reverse(),'math').rows[0].name,'Alpha tool');
}
