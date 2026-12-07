import assert from 'node:assert/strict';
import {requiredPublicationFiles,publicationCoverage,coverageText,loadPublicationCoverage,PUBLICATION_COVERAGE_PATH,MAX_COVERAGE_BYTES} from './publication-coverage.mjs';
const row={status:'listed',files:100,coverage:Object.fromEntries(requiredPublicationFiles.map(n=>[n,n==='article.cls'?2:0])),missing:requiredPublicationFiles.filter(n=>n!=='article.cls')};
const manifest={schema:1,kind:'texlyre-busytex',release:'assets-v1.4.1',upstreamArchiveSha256:'a'.repeat(64),publicationInventory:{basic:row,recommended:{status:'unavailable',reason:'metadata-call'},extra:row}};
const result=publicationCoverage(manifest);
assert.equal(result.basic.covered,1);assert.equal(result.recommended,null);assert.match(coverageText(result,'extra'),/1\/18/);assert.match(coverageText(result,'extra'),/ctexbook.cls/);assert.match(coverageText(result,'recommended'),/不可核验/);
for(const mutate of [m=>m.release='wrong',m=>delete m.publicationInventory.basic,m=>m.publicationInventory.basic.coverage['article.cls']=-1,m=>m.publicationInventory.basic.coverage.bad=1,m=>m.publicationInventory.basic.missing.push('article.cls'),m=>m.publicationInventory.basic.missing[0]='untrusted',m=>m.publicationInventory.basic.files=1]){
 const copy=structuredClone(manifest);mutate(copy);assert.throws(()=>publicationCoverage(copy));
}
const signal=new AbortController().signal;
const fetcher=async(url,options)=>{assert.equal(url,PUBLICATION_COVERAGE_PATH);assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.signal,signal);return new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/json'}})};
assert.deepEqual(await loadPublicationCoverage(fetcher,signal),result);
await assert.rejects(()=>loadPublicationCoverage(async()=>new Response('bad',{status:404}),signal),/无法读取/);
await assert.rejects(()=>loadPublicationCoverage(async()=>new Response('x'.repeat(MAX_COVERAGE_BYTES+1),{headers:{'Content-Type':'application/json'}}),signal),/大小限制/);
await assert.rejects(()=>loadPublicationCoverage(async()=>new Response(Uint8Array.of(255),{headers:{'Content-Type':'application/json'}}),signal));
console.log('Publication coverage UI contract: bounded same-origin metadata, exact keys, missing set, unavailable and invalid evidence passed.');
