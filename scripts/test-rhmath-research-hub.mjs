import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateHub} from './rhmath-research-hub.mjs';
import {researchEntry,researchSearchOptions,RESEARCH_PRESETS} from '../cloudflare-rh/src/latex-research-console.js';
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));const catalog=read('./rhmath-lab-catalog.json'),disc=read('./rhmath-research-disciplines.json'),recipes=read('./rhmath-scientific-recipes.json');const html=generateHub(catalog,disc,recipes,RESEARCH_PRESETS);
assert.equal(html,readFileSync(new URL('../cloudflare-rh/public/research-hub.html',import.meta.url),'utf8'));assert.ok(!/<script\b/i.test(html));
for(const p of catalog){assert.ok(html.includes('?rhMethod='+encodeURIComponent(p.job.operation)+'#rhResearchConsole'));assert.equal(researchEntry('?rhMethod='+p.job.operation).method,p.job.operation)}
for(const d of new Set(Object.values(disc))){assert.ok(html.includes('?rhDiscipline='+encodeURIComponent(d)+'#rhResearchConsole'));assert.equal(researchEntry('?rhDiscipline='+encodeURIComponent(d)).filter,d);assert.equal(researchSearchOptions(d).filter(x=>x.value.startsWith('external:')).length,catalog.filter(p=>disc[p.job.operation]===d).length)}
for(const r of recipes){assert.ok(html.includes('?rhRecipe='+encodeURIComponent(r.id)+'#rhResearchConsole'));assert.equal(researchEntry('?rhRecipe='+r.id).recipe,r.id)}
for(const [i,p] of RESEARCH_PRESETS.entries()){if(p.op==='external_engine_job')continue;assert.ok(html.includes('?rhLocal='+encodeURIComponent(p.op)+'#rhResearchConsole'));assert.equal(researchEntry('?rhLocal='+p.op).local,String(i))}
assert.equal(researchEntry('?rhLocal=evil').local,undefined);assert.equal(researchEntry('?rhMethod=evil').method,null);assert.equal(researchEntry('?rhView=plan').plan,true);console.log('科研中心全目录及深链接回归通过');
