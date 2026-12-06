import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {boundedSync,sourceLine,locateSync,SYNC_LIMIT,nativeSyncText,locateLargeSync,sourceLineRange} from '../cloudflare-rh/src/latex-sync.js';
const raw="SyncTeX Version:1\nInput:1:/tmp/rh/./main.tex\nInput:2:/tmp/rh/./sections/proof.tex\nOutput:pdf\nMagnification:1000\nUnit:1\nX Offset:0\nY Offset:0\nContent:\n{1\nx1,3:11162458,8865054\n}1\n{2\nx2,1:11785051,8865054\n}2\n";
const identity={name:'main.tex',doc:'一\n二\n三',files:new Map([['sections/proof.tex',{}]])};
assert.equal(sourceLine(identity.doc,0),1);
assert.equal(sourceLine(identity.doc,2),2);
assert.equal(sourceLine(identity.doc,identity.doc.length),3);
assert.equal(sourceLine(identity.doc,-1),null);
assert.equal(sourceLine(identity.doc,10),null);
assert.equal(boundedSync(raw),raw);
assert.equal(boundedSync(''),null);
assert.equal(boundedSync('x'.repeat(SYNC_LIMIT+1)),null);
const ok=locateSync(raw,identity,identity.doc,'tex');
assert.deepEqual(ok.points.map(p=>[p.path,p.line,p.page]),[['main.tex',3,1],['sections/proof.tex',1,2]]);
assert.equal(locateSync(raw,identity,identity.doc,'markdown').points.length,0);
assert.equal(locateSync(raw,identity,'changed','tex').points.length,0);
assert.equal(locateSync(raw.replace('Unit:1','Unit:2'),identity,identity.doc,'tex').points.length,0);
assert.equal(locateSync(null,identity,identity.doc,'tex').points.length,0);
console.log('Main SyncTeX source identity, bounded data, exact project paths and line selection passed.');

const gzip=new Uint8Array(gzipSync(raw));
const decoded=await nativeSyncText(gzip);
assert.equal(decoded.raw,raw);
assert.equal(decoded.warning,'');
assert.equal(locateSync(decoded.raw,identity,identity.doc,'tex').points.length,2);
assert.equal((await nativeSyncText(null)).raw,null);
assert.equal((await nativeSyncText(new Uint8Array([1,2,3]))).raw,null);
assert.equal((await nativeSyncText(new Uint8Array([31,139,0]))).raw,null);
assert.equal((await nativeSyncText(new Uint8Array(gzipSync('x'.repeat(SYNC_LIMIT+1))))).raw,null);
const unsupported=await nativeSyncText(new Uint8Array(gzipSync(raw.replace('Output:pdf','Output:xdv'))));
assert.ok(unsupported.raw);
assert.equal(locateSync(unsupported.raw,identity,identity.doc,'tex').points.length,0);
console.log('Native gzip SyncTeX bounded decode, malformed data and coordinate fallback passed.');


// The large-project preview must use native compilation scope, and map
// against the verified archive rather than the currently edited buffer.
const nestedRaw=raw.replace('/tmp/rh/./main.tex','/tmp/rh/book/./main.tex')
 .replace('/tmp/rh/./sections/proof.tex','/tmp/rh/book/../sections/proof.tex');
const archive={files:[
 {path:'book/main.tex',readable:true},
 {path:'sections/proof.tex',readable:true},
 {path:'book/sections/proof.tex',readable:true}
]};
const mapped=locateLargeSync(nestedRaw,archive,'book/main.tex','xelatex');
assert.deepEqual(mapped.points.map(p=>[p.path,p.line,p.page]),[['book/main.tex',3,1],['sections/proof.tex',1,2]]);
assert.deepEqual(mapped.paths,['book/main.tex','sections/proof.tex']);
assert.equal(locateLargeSync(nestedRaw,archive,'book/main.tex','latex-dvips').points.length,0);
const filtered=locateLargeSync(nestedRaw,{files:archive.files.map(f=>({...f,readable:f.path!=='sections/proof.tex'}))},'book/main.tex','xelatex');
assert.deepEqual(filtered.paths,['book/main.tex']);
console.log('Verified large ZIP snapshot, nested native scope and readable-path filter passed.');


const mixedLines='甲\r乙\r\n丙\n丁\r';
for(const [offset,line] of [[0,1],[1,1],[2,2],[3,2],[4,2],[5,3],[6,3],[7,4],[8,4],[9,5]])assert.equal(sourceLine(mixedLines,offset),line);
for(const [line,start,end] of [[1,0,1],[2,2,3],[3,5,6],[4,7,8],[5,9,9]])assert.deepEqual(sourceLineRange(mixedLines,line),{start,end});
assert.equal(sourceLineRange(mixedLines,6),null);
assert.equal(sourceLineRange(mixedLines,0),null);
assert.equal(sourceLine(null,0),null);
assert.equal(sourceLineRange(null,1),null);


// Actual reduced browser XeLaTeX fixture from Actions run 47613038309.
// The real xdvipdfmx text boxes start 14.94 bp after the paragraph's h point.
const xeRaw=['SyncTeX Version:1','Input:1:/main.tex','Input:2:/texlive/texmf-dist/tex/latex/base/article.cls','Output:xdv','Magnification:1000','Unit:1','X Offset:4736287','Y Offset:4736287','Content:','{1','h1,3:4063232,4128768:983040,0,0','g1,4:26673152,4128768','}1','{2','h1,5:4063232,4128768:983040,0,0','g1,6:26673152,4128768','}2','Postamble:','Count:53','Post scriptum:',''].join('\n');
const xeIdentity={...identity,engine:'xelatex'};
const xePoints=locateSync(xeRaw,xeIdentity,xeIdentity.doc,'tex').points;
const {forwardPoint,reversePoint}=await import('../cloudflare-rh/latex-workbench/quick/synctex.mjs');
for(const [line,page] of [[3,1],[5,2]]){
 const point=forwardPoint(xePoints,'main.tex',line);
 assert.equal(point.page,page);
 assert.ok(Math.abs(point.x+983040*72/72.27/65536-148.712)<.01);
 assert.ok(point.y>=126.735144&&point.y<=136.697744);
 assert.equal(reversePoint(xePoints,page,148.712,131.716444).line,line);
}
for(const bad of [xeRaw.replace('X Offset:4736287','X Offset:0'),xeRaw.replace('Y Offset:4736287','Y Offset:1'),xeRaw.replace('Unit:1','Unit:2'),xeRaw.replace('Magnification:1000','Magnification:1200'),xeRaw+'X Offset:4736287\n',xeRaw.replace('Input:1:/main.tex','Input:1:/external/other.tex')]){
 assert.equal(locateSync(bad,xeIdentity,xeIdentity.doc,'tex').points.length,0);
}
assert.equal(locateSync(xeRaw,{...xeIdentity,engine:'pdflatex'},xeIdentity.doc,'tex').points.length,0);
assert.equal(locateSync(xeRaw,identity,identity.doc,'tex').points.length,0);
assert.equal(locateLargeSync(xeRaw,{files:[{path:'main.tex',readable:true}]},'main.tex','xelatex').points.length,0);
assert.equal(locateSync(xeRaw,xeIdentity,'edited','tex').points.length,0);
console.log('Measured browser XDV offsets, two-page source identity, reverse coordinates and unsupported-profile rejection passed.');
