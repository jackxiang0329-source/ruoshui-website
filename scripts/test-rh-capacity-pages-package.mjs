import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventoryPages,verifyPagesContract} from './verify-rh-capacity-pages-package.mjs';
const checkout='a'.repeat(40),release={revision:checkout,openMathSchema:'0009',homepage:'ruoshui-toolbox',rhCollection:'retired'},routes={version:1,include:['/api/*','/texlyre/core/busytex/*'],exclude:[]},html='<input id="unifiedBusytex" type="checkbox">';
verifyPagesContract({release,routes,html},checkout);
for(const fixture of [{release:{...release,openMathSchema:'0006'},routes,html},{release:{...release,revision:'b'.repeat(40)},routes,html},{release,routes:{...routes,include:['/api/*']},html},{release,routes:{...routes,exclude:['/texlyre/*']},html},{release,routes,html:html.replace('>',' checked>')},{release,routes,html:html+html}]){
 assert.throws(()=>verifyPagesContract(fixture,checkout));
}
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
