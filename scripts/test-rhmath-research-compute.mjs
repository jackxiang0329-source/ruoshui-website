import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateCompute} from './rhmath-research-compute.mjs';
import {importScientificProject} from '../cloudflare-rh/src/latex-research-project.js';
import {EXTERNAL_ENGINE_PRESETS,EXTERNAL_SCIENTIFIC_RECIPES} from '../cloudflare-rh/src/latex-research-external.js';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');const html=generateCompute(read('../cloudflare-rh/public/latex.html'));assert.equal(html,read('../cloudflare-rh/public/research-compute.html'));assert.ok(!html.includes('src="/static/latex/workbench.js"'));assert.ok(html.includes('src="/static/latex/research-console.js"'));assert.ok(html.includes('data-research="project-import"'));
for(const p of EXTERNAL_ENGINE_PRESETS){const result=importScientificProject(JSON.stringify(p.job),EXTERNAL_ENGINE_PRESETS);assert.deepEqual(result.jobs,[p.job])}for(const r of EXTERNAL_SCIENTIFIC_RECIPES)assert.deepEqual(importScientificProject(JSON.stringify(r.project),EXTERNAL_ENGINE_PRESETS),r.project);
for(const raw of ['{}','null','[]','{','x'.repeat(1100001),JSON.stringify({...EXTERNAL_ENGINE_PRESETS[0].job,operation:'unknown'})])assert.throws(()=>importScientificProject(raw,EXTERNAL_ENGINE_PRESETS));console.log('独立科研页、全目录清单导入及拒绝路径通过');
