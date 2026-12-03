import assert from 'node:assert/strict';
import {zipSync} from 'fflate';
import {safePath,checkPaths,pack,unpack,rootProject,preferredMain,diagnostics,lineRange,MAX_EXTRAS,directoryEntries,unchangedText,stageDependencyEdit,stageDependencySwitch,mainFromPath,changeDependency,dependencyTree,pathMentions,rewriteLiteralPaths,planReferenceMove} from '../cloudflare-rh/src/latex-project.js';
const e=new TextEncoder(),d=new TextDecoder();
const entries=[['main.tex',e.encode('中文数学稿件')],['sections/proof.tex',e.encode('proof')],['figures/a.png',Uint8Array.of(0,255,1,99)]];
const recovered=new Map(await unpack(pack(entries)));
for(const [name,value] of entries)assert.deepEqual(recovered.get(name),value);
assert.deepEqual(rootProject(entries.map(([p,b])=>['book/'+p,b])).map(x=>x[0]),entries.map(x=>x[0]));
for(const p of ['../a.tex','/a.tex','x\\a.tex','x/../a.tex','CON.tex','x//y.tex','a.','a:foo','__proto__','constructor/a.tex'])assert.throws(()=>safePath(p));
assert.throws(()=>checkPaths(['Main.tex','main.tex']));
assert.throws(()=>checkPaths(['chapters','chapters/a.tex']));
await assert.rejects(unpack(zipSync({'../main.tex':e.encode('bad')})));
await assert.rejects(unpack(zipSync({'a.tex':new Uint8Array(MAX_EXTRAS+1024*1024+1)})));
await assert.rejects(unpack(Uint8Array.of(1,2,3)));
assert.deepEqual(diagnostics('./sections/proof.tex:12: Undefined control sequence\n/other/a.tex:1: no\n! error\nl.8 bad',['main.tex','sections/proof.tex']).located,[{path:'sections/proof.tex',line:12,message:'Undefined control sequence',kind:'error'}]);
assert.equal(diagnostics('! error\nl.8 bad',['main.tex']).located.length,0);
assert.deepEqual(lineRange('a\nbc\nd',2),[2,4]);assert.equal(lineRange('a',2),null);
console.log('RHMath LaTeX project ZIP and diagnostics regression passed (Node, not WASM).');

const normal=pack(entries),broken=normal.slice();
broken[30+'main.tex'.length]^=1;
await assert.rejects(unpack(broken),/CRC/);
assert.deepEqual(new Map(await unpack(zipSync(Object.fromEntries(entries),{level:6}))),new Map(entries));
assert.equal(preferredMain([['main.tex',e.encode('chapter fragment')],['book.tex',e.encode('\\documentclass{book}\\begin{document}')]]),'book.tex');
assert.equal(preferredMain([['main.tex',e.encode('\\documentclass{article}\\begin{document}')],['book.tex',e.encode('\\documentclass{book}\\begin{document}')]]),'main.tex');

// Malformed metadata falsely declares one byte while the compressed stream emits 8192 bytes.
const dishonest=zipSync({'main.tex':new Uint8Array(8192).fill(65)},{level:6});
const view=new DataView(dishonest.buffer,dishonest.byteOffset,dishonest.byteLength),end=dishonest.length-22,central=view.getUint32(end+16,true);
view.setUint32(22,1,true);view.setUint32(central+24,1,true);
await assert.rejects(unpack(dishonest),/实际解压长度超限/);

const folder=[{name:'proof.tex',webkitRelativePath:'chapters/proof.tex'},{name:'a.png',webkitRelativePath:'chapters/figures/a.png'}];
assert.deepEqual(directoryEntries(folder,{keepRoot:true}).map(x=>x[0]),['chapters/proof.tex','chapters/figures/a.png']);
assert.deepEqual(directoryEntries(folder).map(x=>x[0]),['proof.tex','figures/a.png']);
assert.deepEqual(directoryEntries(folder,{keepRoot:true,prefix:'assets'}).map(x=>x[0]),['assets/chapters/proof.tex','assets/chapters/figures/a.png']);
assert.throws(()=>directoryEntries([{name:'x.tex',webkitRelativePath:'x.tex'}]));
assert.throws(()=>directoryEntries([...folder,{name:'x.tex',webkitRelativePath:'other/x.tex'}]));
assert.throws(()=>directoryEntries(folder,{prefix:'../bad'}));
assert.throws(()=>directoryEntries([folder[0],folder[0]]));
assert.equal(mainFromPath('book.ltx'),'book.tex');assert.throws(()=>mainFromPath('chapters/main.tex'));
assert.ok(unchangedText('a\r\nb\r\n','a\nb\n'));assert.ok(!unchangedText('a\r\nb','a\nc'));
console.log('Project directory root/prefix, main path and unchanged byte preservation regression passed.');

const blobA=new Blob(['A']),blobB=new Blob(['B']),original=new Map([['chapters/one.tex',blobA],['figures/a.png',blobB]]);
const moved=changeDependency(original,'main.tex','chapters/one.tex','chapters/two.tex');
assert.equal(moved.get('chapters/two.tex'),blobA);assert.ok(!moved.has('chapters/one.tex'));assert.ok(original.has('chapters/one.tex'));
const copied=changeDependency(original,'main.tex','chapters/one.tex','backup/one.tex',true);
assert.equal(copied.get('backup/one.tex'),blobA);assert.equal(copied.size,3);
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','main.tex'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','figures/a.png'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','figures/a.png/new.tex'));
assert.throws(()=>changeDependency(original,'main.tex','chapters/one.tex','../bad.tex'));
assert.deepEqual(dependencyTree(['chapters/one.tex','figures/a.png','chapters/appendix/two.tex','refs.bib']),{dirs:[{name:'chapters',dirs:[{name:'appendix',dirs:[],files:['chapters/appendix/two.tex']}],files:['chapters/one.tex']},{name:'figures',dirs:[],files:['figures/a.png']}],files:['refs.bib']});
assert.deepEqual(pathMentions([['main.tex','\\input{chapters/one}\n\\input{chapters/two}']], 'chapters/one.tex'),[{path:'main.tex',line:1}]);
console.log('File tree, immutable move/copy, path collision and literal reference hints passed.');

const byteFixture=value=>({arrayBuffer:async()=>new TextEncoder().encode(value).buffer});
const childMap=new Map([['chapter/a.tex',byteFixture('\uFEFFa\r\nb\r\n')],['picture.png',byteFixture('binary')]]);
let validations=0;
const validateChild=()=>{validations++};
const makeChild=(text,name)=>({...byteFixture(text),name});
const unchangedChild=await stageDependencyEdit(childMap,'chapter/a.tex','a\nb\n',validateChild,makeChild);
assert.equal(unchangedChild.files,childMap);assert.equal(unchangedChild.changed,false);assert.equal(validations,0);
const changedChild=await stageDependencyEdit(childMap,'chapter/a.tex','new chapter',validateChild,makeChild);
assert.equal(changedChild.changed,true);assert.equal(validations,1);
assert.equal(changedChild.files.get('picture.png'),childMap.get('picture.png'));
assert.equal(new TextDecoder().decode(await changedChild.files.get('chapter/a.tex').arrayBuffer()),'new chapter');
assert.equal(new TextDecoder().decode(await childMap.get('chapter/a.tex').arrayBuffer()),'a\r\nb\r\n');
await assert.rejects(()=>stageDependencyEdit(childMap,'chapter/a.tex','x'.repeat(1024*1024+1),validateChild,makeChild),/1 MiB/);
await assert.rejects(()=>stageDependencyEdit(childMap,'missing.tex','x',validateChild,makeChild),/未选择/);
await assert.rejects(()=>stageDependencyEdit(childMap,'chapter/a.tex','new',()=>{throw Error('工程超限')},makeChild),/工程超限/);
assert.equal(new TextDecoder().decode(await childMap.get('chapter/a.tex').arrayBuffer()),'a\r\nb\r\n');

const switchOriginal=new Map([['chapters/a.tex',byteFixture('old')],['chapters/b.tex',byteFixture('target\r\n')],['img.png',byteFixture('image')]]);
const switched=await stageDependencySwitch(switchOriginal,'chapters/a.tex','new','chapters/b.tex',validateChild,makeChild);
assert.equal(switched.changed,true);
assert.equal(switched.text,'target\r\n');
assert.equal(new TextDecoder().decode(await switched.files.get('chapters/a.tex').arrayBuffer()),'new');
assert.equal(new TextDecoder().decode(await switchOriginal.get('chapters/a.tex').arrayBuffer()),'old');
assert.equal(switched.files.get('img.png'),switchOriginal.get('img.png'));
const opened=await stageDependencySwitch(switchOriginal,null,'','chapters/b.tex',validateChild,makeChild);
assert.equal(opened.files,switchOriginal);assert.equal(opened.changed,false);
await assert.rejects(()=>stageDependencySwitch(switchOriginal,'chapters/a.tex','new','absent.tex',validateChild,makeChild),/目标子文件/);
await assert.rejects(()=>stageDependencySwitch(switchOriginal,'chapters/a.tex','new','chapters/b.tex',()=>{throw Error('工程超限')},makeChild),/工程超限/);
const invalidTarget=new Map(switchOriginal);
invalidTarget.set('bad.tex',{size:1,arrayBuffer:async()=>Uint8Array.of(255).buffer});
await assert.rejects(()=>stageDependencySwitch(invalidTarget,'chapters/a.tex','new','bad.tex',validateChild,makeChild));
assert.equal(new TextDecoder().decode(await invalidTarget.get('chapters/a.tex').arrayBuffer()),'old');

const renameInput='\\input{chapters/a}\r\n\\include{./chapters/a}\r\\input{chapters/a.tex}\n% \\input{chapters/a}\n\\verb|\\input{chapters/a}|\n\\begin{verbatim}\n\\input{chapters/a}\n\\end{verbatim}\n\\\\input{chapters/a}\n\\input{chapters/ab}';
const renameExpected=renameInput.replace('\\input{chapters/a}','\\input{chapters/b}').replace('\\include{./chapters/a}','\\include{./chapters/b}').replace('\\input{chapters/a.tex}','\\input{chapters/b.tex}');
assert.deepEqual(rewriteLiteralPaths(renameInput,'chapters/a.tex','chapters/b.tex'),{text:renameExpected,count:3});
assert.deepEqual(rewriteLiteralPaths('\\bibliography{one, refs/a ,three}\\addbibresource{refs/a.bib}','refs/a.bib','refs/b.bib'),{text:'\\bibliography{one, refs/b ,three}\\addbibresource{refs/b.bib}',count:2});
assert.deepEqual(rewriteLiteralPaths('\\includegraphics[width=.5\\textwidth]{img/a.png}\\includegraphics{img/a.png}\\includegraphics{img/a}','img/a.png','img/b.png'),{text:'\\includegraphics[width=.5\\textwidth]{img/a.png}\\includegraphics{img/b.png}\\includegraphics{img/a}',count:1});
assert.equal(rewriteLiteralPaths('\\input chapters/a','chapters/a.tex','chapters/b.tex').count,0);
assert.throws(()=>rewriteLiteralPaths('','a.tex','b.txt'));
const makeMove=(bytes,name)=>({size:bytes.length,name,arrayBuffer:async()=>bytes.buffer});
const moveSource=makeMove(e.encode('\uFEFF\\input{chapters/a}\r\n'),'setup.tex'),moveChild=makeMove(e.encode('chapter'),'a.tex'),moveImage=makeMove(Uint8Array.of(255),'x.png');
const moveFiles=new Map([['setup.tex',moveSource],['chapters/a.tex',moveChild],['x.png',moveImage]]);
const movePlan=await planReferenceMove(moveFiles,'main.tex','\\include{chapters/a}','chapters/a.tex','chapters/b.tex',()=>true,makeMove);
assert.equal(movePlan.count,2);assert.equal(movePlan.source,'\\include{chapters/b}');
assert.equal(movePlan.files.get('chapters/b.tex'),moveChild);assert.equal(movePlan.files.get('x.png'),moveImage);
assert.deepEqual([...new Uint8Array(await movePlan.files.get('setup.tex').arrayBuffer())],[...e.encode('\uFEFF\\input{chapters/b}\r\n')]);
assert.equal(moveFiles.get('setup.tex'),moveSource);assert.equal(moveFiles.has('chapters/a.tex'),true);
await assert.rejects(()=>planReferenceMove(moveFiles,'main.tex','\\input{chapters/a}','chapters/a.tex','setup.tex',()=>true,makeMove));
await assert.rejects(()=>planReferenceMove(new Map([...moveFiles,['bad.tex',moveImage]]),'main.tex','\\input{chapters/a}','chapters/a.tex','chapters/b.tex',()=>true,makeMove),/UTF-8/);

// Source diagnostics must locate logical lines in legacy CR and mixed-newline manuscripts.
assert.deepEqual(lineRange('甲\r\n乙\r丙\n',2),[3,4]);
assert.deepEqual(lineRange('甲\r\n乙\r丙\n',3),[5,6]);
assert.deepEqual(lineRange('甲\r\n乙\r丙\n',4),[7,7]);
assert.equal(lineRange('甲\r\n乙\r丙\n',5),null);
assert.equal(safePath('章节/e\u0301.tex'),'章节/é.tex');
assert.throws(()=>checkPaths(['章节/e\u0301.tex','章节/é.tex']));

// Shared importer preserves resource identity and rejects path conflicts before mutation.
assert.equal(rootProject([['书稿/章节/证明.tex',entries[1][1]]])[0][1],entries[1][1]);
assert.equal(rootProject(entries),entries);
assert.throws(()=>directoryEntries([{name:'章',webkitRelativePath:'book/章'},{name:'proof.tex',webkitRelativePath:'book/章/proof.tex'}]),/冲突/);

// A complete manuscript outranks a verbatim code sample or blank file.
assert.equal(preferredMain([['main.tex',e.encode('\\begin{verbatim}\n\\documentclass{book}\\begin{document}\n\\end{verbatim}')],['书稿.tex',e.encode('\\documentclass{ctexbook}\\begin{document}正文')]]),'书稿.tex');
assert.throws(()=>preferredMain([['main.tex',e.encode(' \r\n')]]));


// Chinese paths and NFC references are rewritten literally, never macro-expanded.
const chineseSource='\\input{章节/证明}\r\n\\include{./章节/证明.tex}\n% \\input{章节/证明}\n\\verb|\\input{章节/证明}|\n\\input{章节/证明附录}';
assert.deepEqual(rewriteLiteralPaths(chineseSource,'章节/证明.tex','章节/定理.tex'),{text:chineseSource.replace('\\input{章节/证明}','\\input{章节/定理}').replace('\\include{./章节/证明.tex}','\\include{./章节/定理.tex}'),count:2});
assert.deepEqual(rewriteLiteralPaths('\\input{章节/e\u0301}','章节/é.tex','章节/新章.tex'),{text:'\\input{章节/新章}',count:1});
assert.deepEqual(rewriteLiteralPaths('\\bibliography{文献/数学, refs/other}','文献/数学.bib','文献/代数.bib'),{text:'\\bibliography{文献/代数, refs/other}',count:1});
for(const bad of ['章节/含 空格.tex','章节/宏#名.tex','章节/百分%.tex','../新章.tex'])assert.throws(()=>rewriteLiteralPaths('','章节/证明.tex',bad));
assert.deepEqual(pathMentions([['main.tex','第一行\r\\input{章节/证明}']],'章节/证明.tex'),[{path:'main.tex',line:2}]);
const chineseFiles=new Map([['章节/证明.tex',moveChild],['setup.tex',makeMove(e.encode('\\uFEFF\\input{章节/证明}\\r\\n'.replace('\\uFEFF','\uFEFF').replace('\\r','\r').replace('\\n','\n')),'setup.tex')]]);
const chineseMove=await planReferenceMove(chineseFiles,'main.tex','\\input{章节/证明}','章节/证明.tex','章节/e\u0301.tex',()=>true,makeMove);
assert.equal(chineseMove.source,'\\input{章节/é}');
assert.equal(chineseMove.files.get('章节/é.tex'),moveChild);
assert.equal(chineseMove.files.has('章节/e\u0301.tex'),false);
assert.equal(chineseFiles.has('章节/证明.tex'),true);


// Inline examples of a closing delimiter must never expose hidden references.
const opaqueRename='\\begin{verbatim}\r\nexample \\end{verbatim} \\input{章节/证明}\r\\input{章节/证明}\n\\end{verbatim}\n\\input{章节/证明}';
assert.deepEqual(rewriteLiteralPaths(opaqueRename,'章节/证明.tex','章节/新章.tex'),{text:opaqueRename.slice(0,opaqueRename.lastIndexOf('\\input'))+'\\input{章节/新章}',count:1});
const commentedRename='\\begin{comment}\n\\input{章节/证明}\n\\end{comment}\n\\input{章节/证明}';
assert.equal(rewriteLiteralPaths(commentedRename,'章节/证明.tex','章节/新章.tex').count,1);
assert.equal(rewriteLiteralPaths('\\begin{verbatim}\n\\input{章节/证明}','章节/证明.tex','章节/新章.tex').count,0);
