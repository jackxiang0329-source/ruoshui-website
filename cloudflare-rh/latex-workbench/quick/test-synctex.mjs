import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {parseSync,decodeSync,forwardPoint,reversePoint} from './synctex.mjs';
const fixture="SyncTeX Version:1\nInput:1:/tmp/rh/./main.tex\nInput:2:/usr/share/texlive/texmf-dist/tex/latex/base/article.cls\nOutput:pdf\nMagnification:1000\nUnit:1\nX Offset:0\nY Offset:0\nContent:\n{1\nh1,3:8799518,8865054:983040,0,0\nx1,3:11162458,8865054\n}1\nInput:5:/tmp/rh/./chapters/part.tex\n{2\nh5,1:8799518,8865054:983040,0,0\nx5,1:11785051,8865054\ng5,1:12003504,8865054\nx5,2:19454600,8865054\nx2,1:11785051,8865054\n}2\nPostamble:\nCount:58\n";
const paths=['main.tex','chapters/part.tex'];
const points=parseSync(fixture,paths,'main.tex');
assert.equal(points.length,6);
assert.equal(forwardPoint(points,'main.tex',3).page,1);
const point=forwardPoint(points,'chapters/part.tex',1);assert.equal(point.page,2);assert.ok(Math.abs(point.x-179.153778)<0.01);assert.ok(Math.abs(point.y-134.764618)<0.01);
assert.equal(reversePoint(points,2,point.x,point.y).path,'chapters/part.tex');assert.equal(reversePoint(points,2,point.x,point.y).line,1);
assert.equal(forwardPoint(points,'chapters/part.tex',100),null);assert.equal(reversePoint(points,2,0,0),null);
assert.throws(()=>parseSync(fixture.replace('Unit:1','Unit:2'),paths,'main.tex'));
assert.throws(()=>parseSync(fixture,paths,'unknown.tex'));
assert.equal(await decodeSync(new Uint8Array(gzipSync(fixture))),fixture);
console.log('SyncTeX point records, bounds, source/page mapping and gzip regression passed.');


// Native latexmk starts in the main file directory. A same-named chapter
// in the project root must not receive a child directory's source location.
const nestedPaths=['book/main.tex','book/chapters/one.tex','chapters/one.tex','shared.tex'];
const nested=(inputs)=>'SyncTeX Version:1\n'+inputs+'\nOutput:pdf\nMagnification:1000\nUnit:1\nX Offset:0\nY Offset:0\nContent:\n{1\nx1,3:8799518,8865054\nx2,4:8799518,8865054\n}1\n{2\nx3,5:8799518,8865054\nx4,6:8799518,8865054\n}2\n';
const relative=nested('Input:1:./main.tex\nInput:2:./chapters/one.tex\nInput:3:../shared.tex\nInput:4:../../shared.tex');
const absolute=nested('Input:1:/tmp/job/book/./main.tex\nInput:2:/tmp/job/book/./chapters/one.tex\nInput:3:/tmp/job/book/../shared.tex\nInput:4:/tmp/job/../shared.tex');
for(const raw of [relative,absolute]){
 const mapped=parseSync(raw,nestedPaths,'book/main.tex','main');
 assert.deepEqual(mapped.map(p=>[p.path,p.line,p.page]),[['book/main.tex',3,1],['book/chapters/one.tex',4,1],['shared.tex',5,2]]);
 assert.equal(forwardPoint(mapped,'chapters/one.tex',4),null);
 assert.equal(reversePoint(mapped,2,mapped[2].x,mapped[2].y).path,'shared.tex');
}
const projectScope=nested('Input:1:book/main.tex\nInput:2:chapters/one.tex\nInput:3:../shared.tex');
assert.deepEqual(parseSync(projectScope,nestedPaths,'book/main.tex').map(p=>p.path),['book/main.tex','chapters/one.tex']);
assert.throws(()=>parseSync(relative,nestedPaths,'book/main.tex'));
assert.throws(()=>parseSync(nested('Input:1:/tmp/job/book/main.tex\nInput:2:/tmp/other/book/main.tex'),nestedPaths,'book/main.tex','main'));
assert.throws(()=>parseSync(nested('Input:1:main.tex\nInput:1:chapters/one.tex'),nestedPaths,'book/main.tex','main'));
assert.throws(()=>parseSync(relative,nestedPaths,'book/main.tex','unknown'));
const mixed=nested('Input:1:/tmp/job/book/main.tex\nInput:2:./main.tex\nInput:3:C:/shared.tex\nInput:4:/tmp/job-other/shared.tex');
assert.deepEqual(parseSync(mixed,nestedPaths,'book/main.tex','main').map(p=>p.path),['book/main.tex','book/main.tex']);
console.log('Nested native compilation scope, path collisions, safe parents and ambiguous tag regression passed.');
