import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm,truncate,symlink,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {verifyLatexDist,MAX_ASSET,RHMATH_BROWSER_MODULES,RHMATH_VENDOR_ASSETS,browserBuildOptions,OCR_ASSETS} from './verify-rh-latex-dist.mjs';
// 兼容性契约：固定旧入口，不根据生成结果放宽期望。
const expectedModules=['workbench','math-console','math-worker','research-console','research-worker','session','ai-exam','project-office'];
assert.deepEqual(RHMATH_BROWSER_MODULES.map(m=>m.id),expectedModules);
for(const m of RHMATH_BROWSER_MODULES){
 const options=browserBuildOptions(m,'dist-test');
 assert.deepEqual(options,{
  entryPoints:['cloudflare-rh/src/'+(m.id==='ai-exam'?'ai-exam':'latex-'+m.id)+'.js'],outfile:'dist-test/static/latex/'+m.id+'.js',bundle:true,format:'esm',platform:'browser',target:'es2022',
  ...(['workbench','session'].includes(m.id)?{alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'}}:{}),
  ...(['workbench','ai-exam'].includes(m.id)?{external:['/static/pdf/pdf.mjs']}:{})
 });
}
console.log('8 browser module entry/output and isolation contracts verified.');
const root=await mkdtemp(join(tmpdir(),'rh-latex-dist-'));
try{
 const put=async(p,body)=>{await mkdir(dirname(join(root,p)),{recursive:true});await writeFile(join(root,p),body)};
 const data='test asset',sha256=createHash('sha256').update(data).digest('hex');
 const manifest={schema:1,release:'tl2026-0cc2592f50103429',upstreamManifestSha256:'ad16c58e79097e14a148a913adadca9797f6228b7468426ad18b032193f79198',upstreamWasmSha256:null,assets:Object.fromEntries(['worker.js','busytex.js','xzwasm.js','xzwasm.wasm'].map(name=>[name,{bytes:Buffer.byteLength(data),sha256}]))};
 const page='<link rel="stylesheet" href="/static/latex/katex/katex.min.css"><script type="module" src="/static/latex/workbench.js"></script><script type="module" src="/static/latex/math-console.js"></script><script type="module" src="/static/latex/research-console.js"></script>';
 const reviewPage='<script src="/research-review-core.js"></script><script src="/research-review.js"></script><script src="/research-review-bibliography.js"></script>';
 const fullPage=page+'<a href="/research-hub.html">科研中心</a>'+'<a href="/research-review.html">综述</a><a href="/research-measurement.html">测量</a>'+'<a href="#rhEvidence">文献</a><a href="#rhMeasurement">测量</a><section id="rhEvidence"></section><section id="rhMeasurement"></section>'+reviewPage+'<script src="/research-measurement-core.js"></script><script src="/research-measurement.js"></script>';
 const aiPage='<link rel="stylesheet" href="./style.css"><a href="/research-hub.html">返回平台</a><script type="module" src="/static/latex/ai-exam.js"></script>';
 const collectorPage='<a href="/pdf-collector/rhmath-pdf-collector.py">脚本</a><a href="/pdf-collector/START-RHMATH-PDF.cmd">启动</a><a href="/research-projects.html">项目</a>';
 const hostedPage='<a href="/research-hub.html">平台</a><script type="module" src="./app.mjs"></script><link rel="stylesheet" href="./style.css">';
 const mediaPage='<a href="/research-hub.html">平台</a><a href="/toolbox/media-local.html">本机</a><a href="/toolbox/media-subtitles.html">字幕</a><script type="module" src="/toolbox/media.js"></script>';
 const localPages={};for(const name of ['media-local','media-subtitles']){localPages[name]='<script type="module" src="/toolbox/'+name+'.js"></script>';await put('toolbox/'+name+'.html',localPages[name]);await put('toolbox/'+name+'.js',data);await put('toolbox/'+name+'-core.js',data);}
 localPages['media-subtitles']+='<script type="module" src="/toolbox/media-timeline.js"></script>';await put('toolbox/media-subtitles.html',localPages['media-subtitles']);
 for(const name of ['media-timeline.js','media-timeline-core.js'])await put('toolbox/'+name,data);
 const mdnicePage='<script type="module" src="/toolbox/mdnice.js"></script>';await put('toolbox/mdnice.html',mdnicePage);for(const name of ['mdnice.js','mdnice-core.js','mdnice-library.js','mdnice-config.json','mdnice-formula.js','mdnice-mathjax.js','mdnice-mathjax.LICENSE','markdown-pro.mjs','mdnice-diagram.mjs'])await put('toolbox/'+name,data);
 await put('toolbox/media.html',mediaPage);await put('toolbox/media.js',"import './media-queue.js';");await put('toolbox/media-queue.js',data);
 await put('pdf-collector/index.html',collectorPage);await put('hosted-ai/index.html',hostedPage);
 for(const path of ['pdf-collector/rhmath-pdf-collector.py','pdf-collector/START-RHMATH-PDF.cmd','hosted-ai/app.mjs','hosted-ai/style.css'])await put(path,data);
 await put('exam-ai/index.html',aiPage);await put('exam-ai/style.css',data);await put('static/latex/ai-exam.js',data);await put('static/latex/project-office.js',data);await put('research-compute.html','<section id="rhResearchConsole"></section><a href="/research-review.html">综述</a><a href="/research-measurement.html">测量</a><script type="module" src="/static/latex/research-console.js"></script>');await put('rh-unified-search.js',data);await put('rh-directory-query.js',data);const projectPage='<a href="/research-hub.html">平台</a><script type="module" src="/research-project-ui.mjs"></script>';await put('research-projects.html',projectPage);for(const file of ['research-project-core.mjs','research-project-store.mjs','research-project-ui.mjs'])await put(file,data);await put('research-hub.html','<a href="/exam/">体验</a><a href="/exam-live/">正式</a><a href="/exam-ai/">AI</a><a href="/toolbox/">工具箱</a><a href="/research-projects.html">项目中心</a><a href="/pdf-collector/">PDF</a><a href="/hosted-ai/">AI试运行</a><a href="/toolbox/media.html">媒体</a><a href="/toolbox/media-local.html">本机</a><a href="/toolbox/media-subtitles.html">字幕</a><a href="/toolbox/mdnice.html">排版</a><a href="/research-compute.html#rhResearchConsole">计算</a><a href="/research-review.html">综述</a><a href="/research-measurement.html">测量</a><a href="/latex.html#rhEvidence">文献</a><a href="/latex.html#rhMeasurement">测量</a>');await put('latex.html',fullPage);await put('research-review.html',reviewPage);await put('research-measurement.html','<script src="/research-measurement-core.js"></script><script src="/research-measurement.js"></script>');await put('research-measurement-core.js',data);await put('research-measurement.js',data);
 for(const path of ['research-review-core.js','research-review.js','research-review-bibliography.js'])await put(path,data);
 for(const path of ['static/latex/workbench.js','static/latex/math-console.js','static/latex/math-worker.js','static/latex/research-console.js','static/latex/research-worker.js','static/latex/session.js','static/latex/worker.js','static/latex/busytex.js','static/latex/xzwasm.js','static/pdf/pdf.mjs','static/pdf/pdf.worker.mjs','static/pdf/LICENSE','static/latex/katex/katex.min.css','static/latex/katex/LICENSE','static/latex/katex/fonts/sample.woff2','static/pdf/cmaps/sample.bcmap','static/pdf/iccs/sample.icc','static/pdf/standard_fonts/sample.pfb','static/pdf/wasm/sample.wasm'])await put(path,data);
 for(const name of ['index.html','toolbox.js','toolbox-catalog.js','toolbox-navigation.js','toolbox-core.js','toolbox-extra.js','toolbox-regex-worker.js','toolbox-image.js','toolbox-media.js','toolbox-pdf.js','toolbox-pdf-edit.js','toolbox-local-ocr.js','toolbox-language.js','toolbox-video.js','toolbox-education.js','toolbox-life.js','toolbox-file-audit.js','toolbox-yaml-worker.js','toolbox-document-fields.js','toolbox-steg.js','toolbox-region-data.js','region-data.LICENSE','toolbox-food-data.js','food-data.LICENSE','toolbox-postal-data.js','toolbox-geo-ip.js','pdf-lib.mjs','pdf-lib.LICENSE.md','markdown.mjs','office.mjs','ocr.mjs'])await put('toolbox/'+name,data);
 const toolboxPage='<a href="/toolbox/media.html">媒体</a><a href="/toolbox/media-local.html">本机</a><a href="/toolbox/media-subtitles.html">字幕</a><a href="/toolbox/mdnice.html">排版</a>';await put('toolbox/index.html',toolboxPage);
 for(const name of OCR_ASSETS)await put('static/ocr/'+name,data);await put('static/ocr/manifest.json',JSON.stringify({schema:1,assets:Object.fromEntries(OCR_ASSETS.map(name=>[name,{bytes:Buffer.byteLength(data),sha256}]))}));
 const xzJs='const wasm="/static/latex/xzwasm.wasm";',xzBytes=Buffer.from([0,97,115,109,1,0,0,0]);
 manifest.xzTransform={kind:'same-origin-wasm-v1',upstreamSha256:createHash('sha256').update(xzJs.replace('/static/latex/xzwasm.wasm','data:application/wasm;base64,'+xzBytes.toString('base64'))).digest('hex')};
 for(const [name,body] of [['xzwasm.js',xzJs],['xzwasm.wasm',xzBytes]]){
  await put('static/latex/'+name,body);
  manifest.assets[name]={bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')};
 }
 await put('static/latex/runtime-status.json',JSON.stringify(manifest));
 assert.equal((await verifyLatexDist(root)).files,120);
 // A pinned manifest can omit an upstream WASM digest (explicit null), or supply a lowercase digest.
 await put('static/latex/runtime-status.json',JSON.stringify({...manifest,upstreamWasmSha256:'b'.repeat(64)}));
 assert.equal((await verifyLatexDist(root)).files,120);
 for(const bad of [undefined,'','bad','A'.repeat(64),123]){
  await put('static/latex/runtime-status.json',JSON.stringify({...manifest,upstreamWasmSha256:bad}));
  await assert.rejects(verifyLatexDist(root),/Invalid upstream WASM digest evidence/);
 }
 await put('static/latex/runtime-status.json',JSON.stringify(manifest));
 // A modified JS with a matching local digest must still fail source reconstruction.
 const modified=xzJs+'\n/* unexpected modification */';
 await put('static/latex/xzwasm.js',modified);
 await put('static/latex/runtime-status.json',JSON.stringify({...manifest,assets:{...manifest.assets,'xzwasm.js':{bytes:Buffer.byteLength(modified),sha256:createHash('sha256').update(modified).digest('hex')}}}));
 await assert.rejects(verifyLatexDist(root),/reconstruction digest mismatch/);
 await put('static/latex/xzwasm.js',xzJs);
 await put('static/latex/runtime-status.json',JSON.stringify(manifest));
 await put('static/latex/worker.js','wrong data');await assert.rejects(verifyLatexDist(root),/integrity mismatch/);await put('static/latex/worker.js',data);
 await rm(join(root,'research-review-core.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('research-review-core.js',data);
 await put('research-review.html','missing');await assert.rejects(verifyLatexDist(root),/Missing research review entry/);await put('research-review.html',reviewPage);
 await put('latex.html',fullPage.replace('id="rhEvidence"','id="wrong"'));await assert.rejects(verifyLatexDist(root),/Invalid embedded module contract: review/);await put('latex.html',fullPage);
 const originalHub=await (await import('node:fs/promises')).readFile(join(root,'research-hub.html'),'utf8');
 await put('research-hub.html',originalHub.replace('href="/latex.html#rhEvidence"','href="/latex.html#wrong"'));await assert.rejects(verifyLatexDist(root),/Missing registered module route: review/);await put('research-hub.html',originalHub);

 await put('exam-ai/index.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid AI exam entry/);await put('exam-ai/index.html',aiPage);
 for(const route of ['/exam/','/exam-live/','/exam-ai/','/toolbox/','/research-projects.html','/pdf-collector/','/hosted-ai/','/toolbox/media.html','/toolbox/media-local.html','/toolbox/media-subtitles.html','/toolbox/mdnice.html']){await put('research-hub.html',originalHub.replace('href="'+route+'"','href="/wrong/"'));await assert.rejects(verifyLatexDist(root),/Missing integrated platform route/);await put('research-hub.html',originalHub)}
 await put('pdf-collector/index.html','invalid');await assert.rejects(verifyLatexDist(root),/Missing PDF collector route/);await put('pdf-collector/index.html',collectorPage);
 await put('toolbox/media.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid media tool entry/);await put('toolbox/media.html',mediaPage);
 await put('toolbox/index.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid media tool entry/);await put('toolbox/index.html',toolboxPage);
 await rm(join(root,'toolbox/media.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/media.js',"import './media-queue.js';");
 await rm(join(root,'toolbox/media-queue.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/media-queue.js',data);
 await put('toolbox/media-subtitles.html',localPages['media-subtitles'].replace('src="/toolbox/media-timeline.js"','src="/wrong.js"'));await assert.rejects(verifyLatexDist(root),/Invalid media timeline entry/);await put('toolbox/media-subtitles.html',localPages['media-subtitles']);
 for(const name of ['media-timeline.js','media-timeline-core.js']){await rm(join(root,'toolbox/'+name));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/'+name,data)}
 for(const name of ['media-local','media-subtitles']){await put('toolbox/'+name+'.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid local media entry/);await put('toolbox/'+name+'.html',localPages[name]);for(const suffix of ['.js','-core.js']){await rm(join(root,'toolbox/'+name+suffix));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/'+name+suffix,data)}}
 for(const name of ['mdnice-formula.js','mdnice-mathjax.js','mdnice-mathjax.LICENSE','mdnice-diagram.mjs']){await rm(join(root,'toolbox/'+name));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/'+name,data)}
 await put('toolbox/mdnice.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid Markdown Nice entry/);await put('toolbox/mdnice.html',mdnicePage);
 await rm(join(root,'toolbox/markdown-pro.mjs'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/markdown-pro.mjs',data);
 await put('hosted-ai/index.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid hosted AI entry/);await put('hosted-ai/index.html',hostedPage);
 for(const path of ['pdf-collector/rhmath-pdf-collector.py','pdf-collector/START-RHMATH-PDF.cmd','hosted-ai/app.mjs','hosted-ai/style.css']){await rm(join(root,path));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put(path,data)}
 await put('research-projects.html','invalid');await assert.rejects(verifyLatexDist(root),/Invalid shared project entry/);await put('research-projects.html',projectPage);
 await rm(join(root,'research-project-store.mjs'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('research-project-store.mjs',data);
 await rm(join(root,'static/latex/ai-exam.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('static/latex/ai-exam.js',data);
 await put('static/ocr/eng.traineddata.gz','wrong');await assert.rejects(verifyLatexDist(root),/OCR asset integrity mismatch/);await put('static/ocr/eng.traineddata.gz',data);
 await rm(join(root,'toolbox/ocr.mjs'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/ocr.mjs',data);
 await rm(join(root,'toolbox/office.mjs'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/office.mjs',data);
 for(const path of ['rh-directory-query.js','toolbox/toolbox-catalog.js','toolbox/toolbox-navigation.js']){await rm(join(root,path));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put(path,data)}
 await rm(join(root,'toolbox/toolbox-media.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('toolbox/toolbox-media.js',data);
 await rm(join(root,'static/latex/math-worker.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('static/latex/math-worker.js',data);
 await rm(join(root,'static/latex/research-worker.js'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('static/latex/research-worker.js',data);
 await rm(join(root,'static/pdf/pdf.worker.mjs'));await assert.rejects(verifyLatexDist(root),/ENOENT/);await put('static/pdf/pdf.worker.mjs',data);
 await rm(join(root,'static/pdf/cmaps/sample.bcmap'));await assert.rejects(verifyLatexDist(root),/Empty asset directory/);await put('static/pdf/cmaps/sample.bcmap',data);
 await truncate(join(root,'static/pdf/wasm/sample.wasm'),MAX_ASSET+1);await assert.rejects(verifyLatexDist(root),/oversized/);await put('static/pdf/wasm/sample.wasm',data);
 await put('latex.html','wrong entry');await assert.rejects(verifyLatexDist(root),/missing workbench entry/);await put('latex.html','<script src="/static/latex/workbench.js"></script>');await assert.rejects(verifyLatexDist(root),/missing KaTeX CSS/);await put('latex.html',fullPage);
 await rm(join(root,'static/latex/katex/fonts/sample.woff2'));await assert.rejects(verifyLatexDist(root),/Empty asset directory/);await put('static/latex/katex/fonts/sample.woff2',data);
 await put('static/latex/runtime-status.json',JSON.stringify({...manifest,release:'wrong'}));await assert.rejects(verifyLatexDist(root),/Unexpected TeX runtime/);await put('static/latex/runtime-status.json',JSON.stringify(manifest));
 await rm(join(root,'static/pdf/LICENSE'));await symlink('pdf.mjs',join(root,'static/pdf/LICENSE'));await assert.rejects(verifyLatexDist(root),/Invalid or oversized/);
 await rm(join(root,'static/pdf/LICENSE'));await put('static/pdf/LICENSE',data);
 for(const dir of ['static','static/latex','static/latex/katex','static/pdf']){
  const original=join(root,dir),backup=original+'.real';
  await rename(original,backup);await symlink(backup,original,'dir');
  try{await assert.rejects(verifyLatexDist(root),/Expected asset directory/)}finally{await rm(original);await rename(backup,original)}
 }
 const alias=root+'-link';await symlink(root,alias,'dir');
 try{await assert.rejects(verifyLatexDist(alias),/Expected asset directory/)}finally{await rm(alias)}
 assert.equal((await verifyLatexDist(root)).files,120);
 console.log('20 static release gate regression checks passed (synthetic assets, not WASM).');
}finally{await rm(root,{recursive:true,force:true})}

// 固定原始第三方路径和目录契约，避免清单变化同时放宽验证。
assert.deepEqual(RHMATH_VENDOR_ASSETS.map(a=>[a.source,a.output,a.recursive]),[
 ['node_modules/katex/dist/katex.min.css','static/latex/katex/katex.min.css',false],
 ['node_modules/katex/dist/fonts','static/latex/katex/fonts',true],
 ['node_modules/katex/LICENSE','static/latex/katex/LICENSE',false],
 ['node_modules/pdfjs-dist/legacy/build/pdf.mjs','static/pdf/pdf.mjs',false],
 ['node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs','static/pdf/pdf.worker.mjs',false],
 ['node_modules/pdfjs-dist/cmaps','static/pdf/cmaps',true],
 ['node_modules/pdfjs-dist/iccs','static/pdf/iccs',true],
 ['node_modules/pdfjs-dist/standard_fonts','static/pdf/standard_fonts',true],
 ['node_modules/pdfjs-dist/wasm','static/pdf/wasm',true],
 ['node_modules/pdfjs-dist/LICENSE','static/pdf/LICENSE',false]
]);
console.log('10 vendor resource path contracts verified.');
