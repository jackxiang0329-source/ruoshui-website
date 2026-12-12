import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {parseBusyTexSync,parseSync,decodeSync,forwardPoint,reversePoint,createSyncIndex,nextForwardHit,inspectSyncHeader} from './synctex.mjs';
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


// Representative records from a real XeLaTeX three-page project with
// \input{part} repeated three times; each occurrence receives a new tag.
const repeatedRaw='SyncTeX Version:1\nInput:1:/tmp/job/./main.tex\nInput:5:/tmp/job/./part.tex\nOutput:pdf\nMagnification:1000\nUnit:1\nX Offset:0\nY Offset:0\nContent:\n{1\nh5,3:8799519,9651487:983040,0,0\ng5,3:12685804,9651487\ng5,3:15165031,9651487\n}1\nInput:6:/tmp/job/./part.tex\n{2\nh6,3:8799519,9651487:983040,0,0\ng6,3:12685804,9651487\ng6,3:15165031,9651487\n}2\nInput:7:/tmp/job/./part.tex\n{3\nh7,3:8799519,9651487:983040,0,0\ng7,3:12685804,9651487\ng7,3:15165031,9651487\n}3\n';
const repeatPoints=parseSync(repeatedRaw,['main.tex','part.tex'],'main.tex');
const repeatIndex=createSyncIndex(repeatPoints);
assert.equal(repeatPoints.length,9);
assert.deepEqual(repeatIndex.forwardPages('part.tex',3).map(p=>p.page),[1,2,3]);
assert.ok(repeatIndex.forwardPages('part.tex',3).every(p=>p.kind==='g'));
let previous=null;
for(const page of [1,2,3,1]){
 const hit=nextForwardHit(repeatIndex,'part.tex',3,previous,3);
 assert.equal(hit.point.page,page);
 assert.equal(hit.ordinal,page);
 assert.equal(hit.total,3);
 previous=hit.point;
}
assert.equal(nextForwardHit(repeatIndex,'part.tex',3,previous,1).point.page,1);
assert.equal(nextForwardHit(repeatIndex,'part.tex',3,{...previous,line:2},3).point.page,1);
assert.equal(nextForwardHit(repeatIndex,'part.tex',2,previous,3),null);
assert.equal(nextForwardHit(null,'part.tex',3,null,3),null);
assert.equal(nextForwardHit(repeatIndex,'part.tex',3,null,0),null);
const mixedPriority=createSyncIndex([
 {path:'part.tex',line:3,page:2,x:1,y:2,kind:'h'},
 {path:'part.tex',line:3,page:1,x:1,y:2,kind:'g'},
 {path:'part.tex',line:3,page:3,x:1,y:2,kind:'x'},
 {path:'part.tex',line:3,page:2,x:3,y:4,kind:'x'},
 {path:'part.tex',line:3,page:2,x:5,y:6,kind:'x'},
 {path:'other.tex',line:3,page:1,x:5,y:6,kind:'x'}
]);
assert.equal(mixedPriority.forward('part.tex',3).page,3);
assert.deepEqual(mixedPriority.forwardPages('part.tex',3).map(p=>p.page),[3,1,2]);
assert.equal(mixedPriority.forwardPages('part.tex',3)[2].x,3);
assert.equal(nextForwardHit(mixedPriority,'part.tex',3,null,2).point.page,1);
assert.equal(nextForwardHit(mixedPriority,'other.tex',3,previous,3).point.path,'other.tex');
console.log('Repeated source line, per-page priority, cycle, reset and PDF bounds regression passed.');
assert.deepEqual(inspectSyncHeader(fixture),{supported:true,issues:[]});
assert.deepEqual(inspectSyncHeader(fixture.replace('Output:pdf','Output:xdv')).issues,[{field:'Output',reason:'unsupported'}]);
assert.deepEqual(inspectSyncHeader(fixture.replace('Unit:1','Unit:1\nUnit:2')).issues,[{field:'Unit',reason:'duplicate'}]);
assert.deepEqual(inspectSyncHeader(fixture.replace('Unit:1\n','')+'Unit:1\n').issues,[{field:'Unit',reason:'missing'}]);
assert.deepEqual(inspectSyncHeader(fixture.replaceAll('\n','\r\n')),{supported:true,issues:[]});
assert.throws(()=>parseSync(fixture.replace('Output:pdf','Output:xdv'),paths,'main.tex'),/Output（不支持）/);
assert.throws(()=>parseSync(fixture.replace('Unit:1','Unit:1\nUnit:1'),paths,'main.tex'),/Unit（重复）/);

// Native XeLaTeX -no-pdf + xdvipdfmx fixture, with temporary root normalized.
// Independent synctex view -i '3:1:sections/proof.tex' -o main.pdf:
// Page:1, x:190.366119, y:146.719803.
{
 const raw="SyncTeX Version:1\nInput:1:/tmp/job/./main.tex\nInput:5:/tmp/job/./sections/proof.tex\nOutput:xdv\nMagnification:1000\nUnit:1\nX Offset:4736287\nY Offset:4736287\nContent:\n{1\nh5,3:4063232,4915200:983040,0,0\ng5,3:7786332,4915200\ng5,3:9500099,4915200\ng5,3:11032331,4915200\n}1\n";
 const paths=['main.tex','sections/proof.tex'];
 assert.throws(()=>parseSync(raw,paths,'main.tex'),/Output/);
 const points=parseSync(raw,paths,'main.tex','project',{allowXdv:true});
 const plan={enginePaths:paths,engineMain:'main.tex'};
 assert.deepEqual(parseBusyTexSync(raw,plan,'xe'),points);
 for(const engine of ['pdf','lua','unknown'])assert.throws(()=>parseBusyTexSync(raw,plan,engine));
 for(const engine of ['xe','pdf','lua'])assert.deepEqual(parseBusyTexSync(fixture,{enginePaths:['main.tex','chapters/part.tex'],engineMain:'main.tex'},engine),parseSync(fixture,['main.tex','chapters/part.tex'],'main.tex'));
 assert.throws(()=>parseBusyTexSync(raw.replace('X Offset:4736287','X Offset:0'),plan,'xe'));
 const point=createSyncIndex(points).forward('sections/proof.tex',3);
 assert.equal(point.page,1);assert.equal(point.kind,'g');
 assert.ok(Math.abs(point.x-190.366119)<0.01);
 assert.ok(Math.abs(point.y-146.719803)<0.01);
 assert.equal(createSyncIndex(points).reverse(1,point.x,point.y).line,3);
 for(const changed of [raw.replace('Output:xdv','Output:dvi'),raw.replace('X Offset:4736287','X Offset:0'),raw.replace('Y Offset:4736287','Y Offset:4736288'),raw.replace('Unit:1','Unit:2'),raw.replace('Magnification:1000','Magnification:1200'),raw.replace('Output:xdv','Output:xdv\nOutput:xdv')])assert.throws(()=>parseSync(changed,paths,'main.tex','project',{allowXdv:true}));
 assert.deepEqual(parseSync(fixture,['main.tex','chapters/part.tex'],'main.tex','project',{allowXdv:true}),parseSync(fixture,['main.tex','chapters/part.tex'],'main.tex'));
}
