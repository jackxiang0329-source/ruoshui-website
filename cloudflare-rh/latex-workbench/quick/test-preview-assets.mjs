import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {previewWorker,writePreviewManifest} from './preview-assets.mjs';
assert.equal(previewWorker(['index.js','pdf.worker.min-AbCd_123.mjs']),'assets/pdf.worker.min-AbCd_123.mjs');
assert.equal(previewWorker(['pdf.worker.min-abc.js']),'assets/pdf.worker.min-abc.js');
for(const names of [[],['../pdf.worker.min.mjs'],['pdf.worker.min.mjs','pdf.worker.min.js']])assert.throws(()=>previewWorker(names));
const root=mkdtempSync(join(tmpdir(),'rhmath-preview-'));
try{
 mkdirSync(join(root,'assets'));
 const path=join(root,'assets','pdf.worker.min-test.mjs');
 writeFileSync(path,'');
 assert.throws(()=>writePreviewManifest(root));
 writeFileSync(path,'export {};');
 assert.deepEqual(writePreviewManifest(root),{schema:1,worker:'assets/pdf.worker.min-test.mjs'});
 assert.deepEqual(JSON.parse(readFileSync(join(root,'pdf-preview-assets.json'),'utf8')),{schema:1,worker:'assets/pdf.worker.min-test.mjs'});
}finally{rmSync(root,{recursive:true,force:true})}
console.log('PDF.js worker manifest checks passed.');
