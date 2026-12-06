import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pages,routePath} from '../cloudflare-rh/public/open-math-pages.js';
import {searchEntries} from '../cloudflare-rh/public/rh-unified-search.js';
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
assert.ok(readFileSync(new URL('../cloudflare-rh/public/latex.html',import.meta.url),'utf8').includes('id="rhPublication"'));
const entries=[{href:'/a',name:'LaTeX 出版',context:'数学'}, {href:'/a',name:'LaTeX 出版',context:'重复'},{href:'/b',name:'实验分析',context:'LaTeX 数学'}];
assert.deepEqual(searchEntries(entries,'ＬａＴｅＸ 数学').rows.map(x=>x.href),['/a','/b']);
assert.equal(searchEntries(entries,'latex',1).total,2);
assert.equal(searchEntries(entries,'   ').total,0);
assert.equal(searchEntries(entries,'无匹配').total,0);
console.log('统一平台开放数学路由、单一受限脚本、检索排序与去重通过');
