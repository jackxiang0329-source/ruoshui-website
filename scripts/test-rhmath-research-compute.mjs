import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {generateCompute,generateUnifiedWorkbench,INTEGRATED_TOOLS,integratedToolFiles} from './rhmath-research-compute.mjs';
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
const standaloneTools=Object.fromEntries(INTEGRATED_TOOLS.map(({kind})=>[kind,read('cloudflare-rh/public/research-'+kind+'.html')]));
for(const omitted of INTEGRATED_TOOLS){
 const config=INTEGRATED_TOOLS.map(tool=>tool===omitted?{...tool,enabled:false}:tool);
 const candidate=generateUnifiedWorkbench(html,standaloneTools,config);
 assert.ok(!candidate.includes('id="'+omitted.root+'"'));
 assert.ok(!candidate.includes('href="#'+omitted.root+'"'));
 for(const script of omitted.scripts)assert.ok(!candidate.includes('src="/'+script+'"'));
 for(const keep of config.filter(tool=>tool.enabled!==false)){
  assert.ok(candidate.includes('id="'+keep.root+'"'));
  for(const script of keep.scripts)assert.ok(candidate.includes('src="/'+script+'"'));
 }
 // 禁用内嵌不会删除独立页面和静态资产，也不改变科研计算区。
 assert.deepEqual(integratedToolFiles(config),integratedToolFiles());
 assert.equal(generateCompute(candidate),generateCompute(html));
}
assert.throws(()=>integratedToolFiles([...INTEGRATED_TOOLS,INTEGRATED_TOOLS[0]]),/冲突/);

const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'工作台 DOM 标识不得重复');
for(const id of ['rhResearchConsole','rhMathConsole','rhPublication','rhEditor','rhEvidence','rhMeasurement']){
 assert.ok(ids.includes(id));assert.ok(html.includes('href="#'+id+'"'));
}
for(const {kind,root,prefix,title} of INTEGRATED_TOOLS){
 const standalone=read('cloudflare-rh/public/research-'+kind+'.html');
 const start=standalone.indexOf('<section>'),end=standalone.indexOf('<script ',start);
 assert.ok(start>=0&&end>start);
 const body=standalone.slice(start,end).replace(/\b(id|for)="([^"]+)"/g,(_,a,b)=>a+'="'+prefix+b+'"').replaceAll('<section>','<section class="panel" style="margin-top:12px">');
 assert.ok(html.includes(body),'内嵌模块必须与独立工具同步：'+kind);
 for(const id of [...body.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]))assert.ok(ids.includes(id)&&id.startsWith(prefix));
 const script=read('cloudflare-rh/public/research-'+kind+'.js');
 assert.ok(script.includes("document.getElementById('"+root+"')"));
 assert.ok(script.includes("root.querySelector('#'+prefix+id)"));
 assert.ok(standalone.includes('data-rhmath-module="'+kind+'"'));
 const requiredMatch=script.match(/const required=(\[[^\n]+\]);/);
 assert.ok(requiredMatch,'模块必须声明所需控件');
 const required=JSON.parse(requiredMatch[1]);
 for(const id of required){
  assert.ok(standalone.includes('id="'+id+'"'),'独立控件缺失：'+kind+'/'+id);
  assert.ok(ids.includes(prefix+id),'内嵌控件缺失：'+kind+'/'+id);
 }

 assert.ok(html.includes('<script src="/research-'+kind+'-core.js" defer></script>'));
 assert.ok(html.includes('<script src="/research-'+kind+'.js" defer></script>'));
}
assert.equal(generateCompute(html),read('cloudflare-rh/public/research-compute.html'));
console.log('六大模块同页、独立页面同步、DOM 标识隔离及科研生成器一致性通过');

}

// Exercise actual controller code in an isolated DOM adapter: missing dependencies and absent
// feature roots must not touch unrelated controls. This is not a real-browser test.
{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 for(const {kind,root,prefix} of INTEGRATED_TOOLS){
  const source=read('cloudflare-rh/public/research-'+kind+'.js');
  let touched=0;
  runInNewContext(source,{document:{getElementById:()=>null,body:{dataset:{rhmathModule:'unrelated'},querySelector:()=>{touched++;throw Error('foreign DOM access')}}}});
  assert.equal(touched,0,'未启用模块不能接触其他模块');
  const notice={textContent:''},control={disabled:false},foreign={disabled:false};
  const status=kind==='review'?'notice':'output';
  const embedded={dataset:{},querySelector:selector=>selector==='#'+prefix+status?notice:null,querySelectorAll:()=>[control]};
  runInNewContext(source,{document:{getElementById:id=>id===root?embedded:null,body:{dataset:{},querySelector:()=>{throw Error('全局DOM泄漏')}}}});
  assert.equal(embedded.dataset.rhmathMount,'error');
  assert.ok(notice.textContent.includes('本模块资源不完整'));
  assert.equal(control.disabled,true);
  assert.equal(foreign.disabled,false);
  embedded.dataset.rhmathMount='ready';
  embedded.querySelector=()=>{throw Error('重复挂载')};
  runInNewContext(source,{document:{getElementById:id=>id===root?embedded:null,body:{dataset:{}}}});
 }
 console.log('独立模块缺失资源、未启用与重复挂载隔离回归通过（DOM适配器）');
}
