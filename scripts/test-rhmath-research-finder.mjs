import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-research-finder.js',import.meta.url),'utf8'),ctx);
const a=ctx.RHMathResearchFinder;
const json=name=>JSON.parse(readFileSync(new URL('./'+name,import.meta.url),'utf8'));
const c=json('rhmath-lab-catalog.json'),d=json('rhmath-research-disciplines.json'),r=json('rhmath-scientific-recipes.json');
test('all registered operation identifiers locate the exact real operation first',()=>{
 for(const p of c)assert.equal(a.find(p.job.operation,c,d,r)[0].id,p.job.operation);
});
test('Chinese and English research intent candidates are grounded in the real catalog',()=>{
 for(const [q,id] of [['低通去噪后计算功率谱','signal-spectrum'],['微生物组中心对数比和主成分分析','microbiome-clr-pca'],['气候趋势检验和极值重现期','climate-extremes'],['Kalman state estimation','numpy_kalman_1d'],['Kepler elliptic orbit','scipy_kepler_elliptic'],['地下水降深','scipy_theis_drawdown']]){
  const hits=a.find(q,c,d,r);assert.ok(hits.some(x=>x.id===id),q);assert.ok(hits.length<=8);
  for(const x of hits)assert.ok(x.type==='recipe'?r.some(y=>y.id===x.id):c.some(y=>y.job.operation===x.id));
 }
});
test('unknown intent, size and no invented parameter values',()=>{
 assert.equal(a.find('zzzzqxyz',c,d,r).length,0);assert.throws(()=>a.find('x'.repeat(501),c,d,r));
 const h=a.find('scipy_sir_model',c,d,r)[0];assert.ok(h.parameters.every(x=>typeof x==='string'));assert.equal(h.job,undefined);
});
