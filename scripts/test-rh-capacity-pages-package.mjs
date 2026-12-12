import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventoryPages,verifyPagesContract,verifyCompletePagesTls} from './verify-rh-capacity-pages-package.mjs';
const checkout='a'.repeat(40),release={revision:checkout,openMathSchema:'0009',homepage:'ruoshui-toolbox',rhCollection:'retired'},routes={version:1,include:['/api/*','/texlyre/core/busytex/*'],exclude:[]},html='<input id="unifiedBusytex" type="checkbox">';
verifyPagesContract({release,routes,html},checkout);
for(const fixture of [{release:{...release,openMathSchema:'0006'},routes,html},{release:{...release,revision:'b'.repeat(40)},routes,html},{release,routes:{...routes,include:['/api/*']},html},{release,routes:{...routes,exclude:['/texlyre/*']},html},{release,routes,html:html.replace('>',' checked>')},{release,routes,html:html+html}]){
 assert.throws(()=>verifyPagesContract(fixture,checkout));
}
const htmlSha='c'.repeat(64),fontNames=['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'];
const trial=(engine,width,height)=>({status:'pass',pdfBytes:1024,pdfSha256:'d'.repeat(64),cancelledBeforeRetry:false,engine,viewport:{width,height},elapsedMs:1000,embeddedFonts:fontNames});
const tls={scope:'isolated-complete-pages-tls-not-cloudflare',origin:'https://capacity-fixture.rhmath.pages.dev',releaseReady:false,remoteWriteAllowed:false,complete:true,siteIdentity:{checkout,htmlSha256:htmlSha},trials:{'preview-xe':trial('xelatex',1280,900),'preview-lua':trial('lualatex',390,844),'reject-baseline':{status:'pass'}}};
verifyCompletePagesTls(tls,checkout,htmlSha);
for(const mutate of [
 x=>x.scope='isolated-local-tls-preview-not-cloudflare',x=>x.origin='https://rhmath.pages.dev',x=>x.releaseReady=true,x=>x.remoteWriteAllowed=true,x=>x.complete=false,x=>x.siteIdentity.checkout='b'.repeat(40),x=>x.siteIdentity.htmlSha256='e'.repeat(64),x=>delete x.trials['preview-lua'],x=>x.trials['reject-baseline'].status='fail',x=>x.trials['preview-xe'].embeddedFonts.pop(),x=>x.trials['preview-lua'].engine='xelatex',x=>x.trials['preview-lua'].viewport.width=1280,x=>x.trials['preview-xe'].pdfSha256='invalid',x=>x.trials['preview-xe'].pdfBytes=0,x=>x.trials['preview-xe'].cancelledBeforeRetry=true,x=>x.trials['preview-lua'].elapsedMs=0]){
 const bad=structuredClone(tls);mutate(bad);assert.throws(()=>verifyCompletePagesTls(bad,checkout,htmlSha));
}
console.log('PASS: complete Pages TLS evidence identity, six fonts, PDF digest, three trials, 16 tamper cases');
const root=await mkdtemp(join(tmpdir(),'rhmath-pages-contract-'));
try{
 await writeFile(join(root,'index.html'),'fixture');
 const result=await inventoryPages(root);
 assert.equal(result['index.html'].bytes,7);
 await symlink(join(root,'index.html'),join(root,'link'));
 await assert.rejects(inventoryPages(root),/Invalid Pages file/);
 await rm(join(root,'link'));
 await mkdir(join(root,'texlyre/core'),{recursive:true});
 await assert.rejects(inventoryPages(root),/R2 resources/);
}finally{await rm(root,{recursive:true,force:true})}
console.log('PASS: Pages candidate revision, routes, disabled global default, inventory and R2 exclusion');
