import {cp,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {build} from 'esbuild';
import {stageLatex} from './stage-latex.mjs';
import {verifyLatexDist} from './verify-rh-latex-dist.mjs';
import {resolve} from 'node:path';
const destination=resolve(process.argv[2]||'dist-rh');
// Fail on regressions before any runtime network request.
for(const test of ['scripts/test-rh-professional.mjs','scripts/test-rh-latex-ai-project.mjs','scripts/test-rh-latex-dist.mjs','scripts/test-rh-latex-asset-cache.mjs','cloudflare-rh/latex-workbench/quick/test-zip.mjs','scripts/test-rh-latex-project.mjs','scripts/test-rh-latex-exam-editions.mjs','scripts/test-rh-latex-file-tabs.mjs','scripts/test-rh-latex-bib-library.mjs','scripts/test-rh-latex-bib-audit.mjs','scripts/test-rh-latex-native-handoff.mjs','scripts/test-rh-latex-distribution-audit.mjs','scripts/test-rh-latex-history.mjs','cloudflare-rh/latex-workbench/quick/test-project-import.mjs','scripts/test-rh-latex-local.mjs','scripts/test-rh-latex-editor.mjs','scripts/test-rh-latex-starters.mjs','scripts/test-rh-latex-advanced.mjs','scripts/test-rh-latex-library.mjs','scripts/test-rh-latex-health.mjs','scripts/test-rh-latex-engine-gate.mjs','scripts/test-rh-latex-session.mjs','scripts/test-rh-latex-sync.mjs','cloudflare-rh/latex-workbench/quick/test-pdf-navigation.mjs','scripts/test-rh-latex-diagnose.mjs','scripts/test-rh-latex-assist.mjs','scripts/test-rh-latex-index.mjs','scripts/test-rh-latex-compile-cache.mjs','cloudflare-rh/latex-workbench/quick/test-compile-cache.mjs','scripts/test-rh-latex-source-plan.mjs','scripts/test-rh-latex-log.mjs','cloudflare-rh/latex-workbench/quick/test-project-profile.mjs']){
 const r=spawnSync(process.execPath,[test],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)
}
await mkdir(destination,{recursive:true});
await cp('cloudflare-rh/public/latex.html',destination+'/latex.html');
await mkdir(destination+'/latex',{recursive:true});
await cp('cloudflare-rh/public/latex/examples',destination+'/latex/examples',{recursive:true});
await cp('cloudflare-rh/public/_headers',destination+'/_headers');
await build({entryPoints:['cloudflare-rh/src/latex-workbench.js'],outfile:destination+'/static/latex/workbench.js',bundle:true,format:'esm',platform:'browser',target:'es2022',alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'},external:['/static/pdf/pdf.mjs']});
await build({entryPoints:['cloudflare-rh/src/latex-session.js'],outfile:destination+'/static/latex/session.js',bundle:true,format:'esm',platform:'browser',target:'es2022',alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'}});
await stageLatex(destination+'/static/latex');
await mkdir(destination+'/static/latex/katex',{recursive:true});
for(const name of ['katex.min.css','fonts'])await cp('node_modules/katex/dist/'+name,destination+'/static/latex/katex/'+name,{recursive:true});
await cp('node_modules/katex/LICENSE',destination+'/static/latex/katex/LICENSE');
await mkdir(destination+'/static/pdf',{recursive:true});
for(const [from,to] of [['legacy/build/pdf.mjs','pdf.mjs'],['legacy/build/pdf.worker.min.mjs','pdf.worker.mjs'],...['cmaps','iccs','standard_fonts','wasm','LICENSE'].map(x=>[x,x])])await cp('node_modules/pdfjs-dist/'+from,destination+'/static/pdf/'+to,{recursive:true});

console.log('LaTeX static asset verification:',await verifyLatexDist(destination));
console.log('RHMath LaTeX workbench assets ready: '+destination);
