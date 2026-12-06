import {cp,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
const args=process.argv.slice(2);
const checkOnly=args.includes('--check-only');
const destination=resolve(args.find(a=>a!=='--check-only')||'dist-rh');
// Fixed phase labels only: do not publish environment variables, logs or credentials in CI summaries.
async function stage(name,action){
 console.log('[RHMath] 开始：'+name);
 const report=status=>{console.log('[RHMath] '+status+'：'+name);if(process.env.GITHUB_STEP_SUMMARY){try{appendFileSync(process.env.GITHUB_STEP_SUMMARY,'- '+status+'：'+name+'\n')}catch{console.warn('[RHMath] 无法写入 CI 阶段摘要。')}}};
 try{const result=await action();report('通过');return result}catch(e){report('失败');console.error('[RHMath] 构建阻断阶段：'+name);throw e}
}
// Fail on regressions before any runtime network request.
for(const test of ['scripts/test-rhmath-professional-parameters.mjs','scripts/test-rhmath-research-compute.mjs','scripts/test-rhmath-unified-workbench.mjs','scripts/test-rhmath-research-hub.mjs','scripts/test-rhmath-measurement.mjs','scripts/test-rhmath-handoff.mjs','scripts/test-rhmath-review.mjs','scripts/test-rh-professional.mjs','scripts/test-rh-latex-ai-project.mjs','scripts/test-rh-office-local.mjs','scripts/test-rh-office-math.mjs','scripts/test-rh-office-research.mjs','scripts/test-rh-latex-office-visual-geometry.mjs','scripts/test-rh-latex-tool-review.mjs','scripts/test-rh-joint-publication.mjs','scripts/test-rh-latex-dist.mjs','scripts/test-rh-latex-asset-cache.mjs','cloudflare-rh/latex-workbench/quick/test-zip.mjs','scripts/test-rh-latex-project.mjs','scripts/test-rh-latex-exam-editions.mjs','scripts/test-rh-latex-file-tabs.mjs','scripts/test-rh-latex-bib-library.mjs','scripts/test-rh-latex-bib-audit.mjs','scripts/test-rh-latex-native-handoff.mjs','scripts/test-rh-latex-distribution-audit.mjs','scripts/test-rh-latex-history.mjs','cloudflare-rh/latex-workbench/quick/test-project-import.mjs','scripts/test-rh-latex-local.mjs','scripts/test-rh-latex-editor.mjs','scripts/test-rh-latex-starters.mjs','scripts/test-rh-latex-advanced.mjs','scripts/test-rh-latex-library.mjs','scripts/test-rh-latex-health.mjs','scripts/test-rh-latex-engine-gate.mjs','scripts/test-rh-latex-session.mjs','scripts/test-rh-latex-sync.mjs','cloudflare-rh/latex-workbench/quick/test-pdf-navigation.mjs','scripts/test-rh-latex-diagnose.mjs','scripts/test-rh-latex-assist.mjs','scripts/test-rh-latex-index.mjs','scripts/test-rh-latex-compile-cache.mjs','cloudflare-rh/latex-workbench/quick/test-compile-cache.mjs','scripts/test-rh-latex-source-plan.mjs','scripts/test-rh-latex-log.mjs','cloudflare-rh/latex-workbench/quick/test-project-profile.mjs']){
 await stage(test,()=>{const r=spawnSync(process.execPath,[test],{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)throw Error('测试进程未成功退出：'+(r.status??r.signal??'unknown'))})
}
if(checkOnly){console.log('[RHMath] 回归门禁完成（未打包、未请求运行时资源、未部署）。');process.exit(0)}
const {build}=await stage('加载 esbuild',()=>import('esbuild'));
const {stageLatex}=await stage('加载 TeX 资源构建模块',()=>import('./stage-latex.mjs'));
const {verifyLatexDist}=await stage('加载静态产物核验模块',()=>import('./verify-rh-latex-dist.mjs'));
await stage('复制出版工作台静态资源',async()=>{
await mkdir(destination,{recursive:true});
await cp('cloudflare-rh/public/latex.html',destination+'/latex.html');
for(const asset of ['research-compute.html','research-hub.html','rh-unified-search.js','research-review.html','research-review.js','research-review-core.js','research-measurement.html','research-measurement.js','research-measurement-core.js'])await cp('cloudflare-rh/public/'+asset,destination+'/'+asset);
await cp('scripts/rhmath-bibliography.js',destination+'/research-review-bibliography.js');
await mkdir(destination+'/latex',{recursive:true});
await cp('cloudflare-rh/public/latex/examples',destination+'/latex/examples',{recursive:true});
await cp('cloudflare-rh/public/_headers',destination+'/_headers');
});
await stage('打包出版工作台',()=>build({entryPoints:['cloudflare-rh/src/latex-workbench.js'],outfile:destination+'/static/latex/workbench.js',bundle:true,format:'esm',platform:'browser',target:'es2022',alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'},external:['/static/pdf/pdf.mjs']}));
await stage('打包本机数学计算台',()=>build({entryPoints:['cloudflare-rh/src/latex-math-console.js'],outfile:destination+'/static/latex/math-console.js',bundle:true,format:'esm',platform:'browser',target:'es2022'}));
await stage('打包本机数学计算线程',()=>build({entryPoints:['cloudflare-rh/src/latex-math-worker.js'],outfile:destination+'/static/latex/math-worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022'}));
await stage('打包本机科研工作台',()=>build({entryPoints:['cloudflare-rh/src/latex-research-console.js'],outfile:destination+'/static/latex/research-console.js',bundle:true,format:'esm',platform:'browser',target:'es2022'}));
await stage('打包科研计算线程',()=>build({entryPoints:['cloudflare-rh/src/latex-research-worker.js'],outfile:destination+'/static/latex/research-worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022'}));
await stage('打包独立编译会话',()=>build({entryPoints:['cloudflare-rh/src/latex-session.js'],outfile:destination+'/static/latex/session.js',bundle:true,format:'esm',platform:'browser',target:'es2022',alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'}}));
await stage('准备 TeX 运行时资源',()=>stageLatex(destination+'/static/latex'));
await stage('复制 KaTeX 与 PDF.js 资源',async()=>{
await mkdir(destination+'/static/latex/katex',{recursive:true});
for(const name of ['katex.min.css','fonts'])await cp('node_modules/katex/dist/'+name,destination+'/static/latex/katex/'+name,{recursive:true});
await cp('node_modules/katex/LICENSE',destination+'/static/latex/katex/LICENSE');
await mkdir(destination+'/static/pdf',{recursive:true});
for(const [from,to] of [['legacy/build/pdf.mjs','pdf.mjs'],['legacy/build/pdf.worker.min.mjs','pdf.worker.mjs'],...['cmaps','iccs','standard_fonts','wasm','LICENSE'].map(x=>[x,x])])await cp('node_modules/pdfjs-dist/'+from,destination+'/static/pdf/'+to,{recursive:true});

});
console.log('LaTeX static asset verification:',await stage('核验完整静态产物',()=>verifyLatexDist(destination)));
console.log('RHMath LaTeX workbench assets ready: '+destination);
