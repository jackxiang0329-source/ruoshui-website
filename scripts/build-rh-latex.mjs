import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
const args=process.argv.slice(2);
const checkOnly=args.includes('--check-only');
const destination=resolve(args.find(a=>a!=='--check-only')||'dist-rh');
const unifiedDefault=process.env.RHMATH_UNIFIED_DEFAULT??'0';
if(!['0','1'].includes(unifiedDefault)||unifiedDefault==='1'&&!process.env.RHMATH_UNIFIED_BRIDGE_DIR)throw Error('统一默认内核必须明确启用且提供完整桥接安装目录');
// Fixed phase labels only: do not publish environment variables, logs or credentials in CI summaries.
async function stage(name,action){
 console.log('[RHMath] 开始：'+name);
 const report=status=>{console.log('[RHMath] '+status+'：'+name);if(process.env.GITHUB_STEP_SUMMARY){try{appendFileSync(process.env.GITHUB_STEP_SUMMARY,'- '+status+'：'+name+'\n')}catch{console.warn('[RHMath] 无法写入 CI 阶段摘要。')}}};
 try{const result=await action();report('通过');return result}catch(e){report('失败');console.error('[RHMath] 构建阻断阶段：'+name);throw e}
}
// Fail on regressions before any runtime network request.
for(const test of ['scripts/test-rhmath-shared-model.mjs','scripts/test-rhmath-platform-project.mjs','scripts/test-rhmath-ai-exam.mjs','scripts/test-rhmath-toolbox.mjs','scripts/test-rhmath-mdnice.mjs','scripts/test-rhmath-mdnice-library.mjs','scripts/test-rhmath-mdnice-sync.mjs','scripts/test-rhmath-media.mjs','scripts/test-rhmath-media-upstream-limit.mjs','scripts/test-rhmath-media-budget.mjs','scripts/test-rhmath-media-budget-gateway.mjs','scripts/test-rhmath-media-queue.mjs','scripts/test-rhmath-media-cooldown.mjs','scripts/test-rhmath-media-cooldown-controller.mjs','scripts/test-rhmath-cobalt-deploy.mjs','scripts/test-rhmath-cobalt-keys.mjs','scripts/test-rhmath-media-local.mjs','scripts/test-rhmath-media-assets.mjs','scripts/test-rhmath-media-r2-plan.mjs','scripts/test-rhmath-media-asset-stream.mjs','scripts/test-rhmath-worker-resource-isolation.mjs','scripts/test-rhmath-media-subtitles.mjs','scripts/test-rhmath-subtitle-import.mjs','scripts/test-rhmath-media-timeline.mjs','scripts/test-rhmath-transcribe.mjs','scripts/test-rhmath-transcribe-lifecycle.mjs','scripts/test-rhmath-professional-parameters.mjs','scripts/test-rhmath-research-compute.mjs','scripts/test-rhmath-research-hub.mjs','scripts/test-rhmath-measurement.mjs','scripts/test-rhmath-handoff.mjs','scripts/test-rhmath-review.mjs','scripts/test-rh-professional.mjs','scripts/test-rh-latex-ai-project.mjs','scripts/test-rh-office-local.mjs','scripts/test-rh-office-math.mjs','scripts/test-rh-office-research.mjs','scripts/test-rh-latex-office-visual-geometry.mjs','scripts/test-rh-latex-tool-review.mjs','scripts/test-rh-joint-publication.mjs','scripts/test-rh-latex-dist.mjs','scripts/test-rh-latex-asset-cache.mjs','cloudflare-rh/latex-workbench/quick/test-zip.mjs','scripts/test-rh-latex-project.mjs','scripts/test-rh-latex-exam-editions.mjs','scripts/test-rh-latex-file-tabs.mjs','scripts/test-rh-latex-bib-library.mjs','scripts/test-rh-latex-bib-audit.mjs','scripts/test-rh-latex-native-handoff.mjs','scripts/test-rh-latex-distribution-audit.mjs','scripts/test-rh-latex-history.mjs','cloudflare-rh/latex-workbench/quick/test-project-import.mjs','scripts/test-rh-latex-local.mjs','scripts/test-rh-latex-editor.mjs','scripts/test-rh-latex-starters.mjs','scripts/test-rh-latex-advanced.mjs','scripts/test-rh-latex-library.mjs','scripts/test-rh-latex-health.mjs','scripts/test-rh-latex-engine-gate.mjs','scripts/test-rh-latex-session.mjs','scripts/test-rh-unified-bridge-stage.mjs','scripts/test-rh-unified-asset-route.mjs','scripts/test-rh-latex-sync.mjs','cloudflare-rh/latex-workbench/quick/test-pdf-navigation.mjs','scripts/test-rh-latex-diagnose.mjs','scripts/test-rh-latex-assist.mjs','scripts/test-rh-latex-index.mjs','scripts/test-rh-latex-compile-cache.mjs','cloudflare-rh/latex-workbench/quick/test-compile-cache.mjs','scripts/test-rh-latex-source-plan.mjs','scripts/test-rh-latex-log.mjs','cloudflare-rh/latex-workbench/quick/test-project-profile.mjs']){
 await stage(test,()=>{const r=spawnSync(process.execPath,[...(['scripts/test-rhmath-media-budget.mjs','scripts/test-rhmath-media-budget-gateway.mjs'].includes(test)?['--experimental-sqlite']:[]),test],{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)throw Error('测试进程未成功退出：'+(r.status??r.signal??'unknown'))})
}
if(checkOnly){console.log('[RHMath] 回归门禁完成（未打包、未请求运行时资源、未部署）。');process.exit(0)}
const {build}=await stage('加载 esbuild',()=>import('esbuild'));
const {stageLatex}=await stage('加载 TeX 资源构建模块',()=>import('./stage-latex.mjs'));
const {verifyLatexDist,RHMATH_STATIC_FILES,RHMATH_BROWSER_MODULES,RHMATH_VENDOR_ASSETS,browserBuildOptions}=await stage('加载静态产物核验模块',()=>import('./verify-rh-latex-dist.mjs'));
await stage('复制出版工作台静态资源',async()=>{
await mkdir(destination,{recursive:true});
await mkdir(destination+'/toolbox',{recursive:true});
await mkdir(destination+'/exam-ai',{recursive:true});
await mkdir(destination+'/pdf-collector',{recursive:true});
await mkdir(destination+'/hosted-ai',{recursive:true});
for(const {source,output} of RHMATH_STATIC_FILES)await cp(source,destination+'/'+output);
await mkdir(destination+'/latex',{recursive:true});
await cp('cloudflare-rh/public/latex/examples',destination+'/latex/examples',{recursive:true});
await cp('cloudflare-rh/public/_headers',destination+'/_headers');
await cp('node_modules/pdf-lib/dist/pdf-lib.esm.min.js',destination+'/toolbox/pdf-lib.mjs');
await cp('node_modules/pdf-lib/LICENSE.md',destination+'/toolbox/pdf-lib.LICENSE.md');
});
for(const module of RHMATH_BROWSER_MODULES)await stage('打包'+module.label,()=>build(browserBuildOptions(module,destination)));
await stage('准备本机OCR静态模型与运行时',async()=>{const {stageToolboxOcr}=await import('./stage-toolbox-ocr.mjs');await stageToolboxOcr(destination+'/static/ocr')});
await stage('打包按需私有 OCR 客户端',()=>build({entryPoints:['cloudflare-rh/src/toolbox-ocr.js'],outfile:destination+'/toolbox/ocr.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'}));
await stage('打包按需 Office 文本转换',()=>build({entryPoints:['cloudflare-rh/src/toolbox-office.js'],outfile:destination+'/toolbox/office.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'}));
await stage('打包按需 Markdown 编辑器',()=>build({entryPoints:['cloudflare-rh/src/toolbox-markdown.js'],outfile:destination+'/toolbox/markdown.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'}));
await stage('打包专业 Markdown 排版',()=>build({entryPoints:['cloudflare-rh/src/mdnice-renderer.js'],outfile:destination+'/toolbox/markdown-pro.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'}));
await stage('打包按需 Mermaid 流程图',()=>build({entryPoints:['cloudflare-rh/src/mdnice-diagram.js'],outfile:destination+'/toolbox/mdnice-diagram.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'inline'}));
await stage('准备 Markdown 公式 SVG 引擎',async()=>{const {stageMathJax}=await import('./mdnice/stage-mathjax.mjs');await stageMathJax(destination+'/toolbox')});
await stage('准备 TeX 运行时资源',()=>stageLatex(destination+'/static/latex'));
await stage('复制 KaTeX 与 PDF.js 资源',async()=>{
 await mkdir(destination+'/static/latex/katex',{recursive:true});
 await mkdir(destination+'/static/pdf',{recursive:true});
 for(const {source,output,recursive} of RHMATH_VENDOR_ASSETS)await cp(source,destination+'/'+output,{recursive});
});
if(process.env.RHMATH_UNIFIED_BRIDGE_DIR){
 await stage('安装统一BusyTeX桥接及对应源码（不含大型运行时）',async()=>{
  const {stageBridge}=await import('./stage-rh-unified-bridge.mjs');
  await mkdir(destination+'/texlyre',{recursive:true});
  await stageBridge(process.env.RHMATH_UNIFIED_BRIDGE_DIR,destination+'/texlyre/rhmath-bridge');
  if(unifiedDefault==='1'){
   const path=destination+'/latex.html',html=await readFile(path,'utf8');
   const anchor='<input id="unifiedBusytex" type="checkbox">';
   if(html.split(anchor).length!==2)throw Error('统一默认内核页面锚点异常');
   await writeFile(path,html.replace(anchor,'<input id="unifiedBusytex" type="checkbox" checked>'));
  }
 });
}
console.log('LaTeX static asset verification:',await stage('核验完整静态产物',()=>verifyLatexDist(destination)));
console.log('RHMath LaTeX workbench assets ready: '+destination);
