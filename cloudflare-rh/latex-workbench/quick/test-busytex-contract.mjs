import assert from 'node:assert/strict';
import {runnerOptions,compileOptions,progressText,syncArtifact,standardPage,previewGeometry,previewPage,resultWarnings} from './busytex-contract.mjs';
const progress=()=>{},r=runnerOptions('extra',progress);
assert.equal(r.engineMode,'combined');assert.deepEqual(r.preloadDataPackages,['/texlyre/core/busytex/texlive-extra.js']);assert.equal(r.onDownloadProgress,progress);assert.deepEqual(r.catalogDataPackages,[]);
assert.throws(()=>runnerOptions('../bad',progress));
const snapshot={main:'chapters/main.tex',input:'中文',additionalFiles:[{path:'chapters/proof.tex',content:Uint8Array.of(1)}],settings:{biber:true,bibtex:false,index:true}};
const c=compileOptions(snapshot);assert.equal(c.mainTexPath,snapshot.main);assert.equal(c.input,snapshot.input);assert.equal(c.biber,true);assert.equal(c.makeindex,true);assert.equal(c.shellEscape,false);assert.deepEqual(c.shellHandlerScripts,[]);assert.equal(c.remoteEndpoint,undefined);
assert.match(progressText({percent:25.8}),/25%/);assert.doesNotMatch(progressText({percent:Infinity}),/%/);
assert.equal(syncArtifact(null),null);assert.equal(syncArtifact(Uint8Array.of(31,139,0)).suffix,'.synctex.gz');assert.equal(syncArtifact(Uint8Array.of(83,121,110)).suffix,'.synctex');
assert.equal(standardPage({rotate:0,userUnit:1,view:[0,0,600,800]}),true);assert.equal(standardPage({rotate:0,userUnit:2,view:[0,0,600,800]}),false);assert.equal(standardPage({rotate:90,userUnit:1,view:[0,0,600,800]}),false);
console.log('BusyTeX 1.4.1 contract, progress, SyncTeX artifacts and page units passed.');

assert.equal(previewPage('2',3),2);for(const input of ['0','4','1.2','1e0','-1',''])assert.equal(previewPage(input,3),null);
const large=previewGeometry(10000,20000,900,2,2);assert.ok(large.scale*20000<=2400);assert.ok(large.scale**2*10000*20000<=4000000);
assert.throws(()=>previewGeometry(0,100,800,1));assert.throws(()=>previewGeometry(100,100,800,3));
assert.deepEqual(resultWarnings('Missing character: x\nLaTeX Warning: There were undefined references.\nOverfull \\hbox').map(x=>x.code),['missing-glyph','references','layout']);
assert.equal(resultWarnings('Output written on main.pdf').length,0);
console.log('Independent PDF preview geometry, page input and log warning tests passed.');
