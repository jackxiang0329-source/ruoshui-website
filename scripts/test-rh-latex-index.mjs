import assert from 'node:assert/strict';
import {searchProject,indexProject,citationInventory,lookupProjectKey,planLiteralReplacement,canUndoProjectReplacement} from '../cloudflare-rh/src/latex-index.js';
const files=[['main.tex','\\label{thm:a}\n\\ref{thm:a}\n\\eqref{missing}\n\\cite[see]{book,absent}\n% \\label{comment}\n\\verb|\\label{ignored}|\n\\begin{verbatim}\n\\label{ignored2}\n\\end{verbatim}'],['chapters/a.tex','\\label{thm:a}\n\\bibitem{manual}'],['refs.bib','@book{book,\n title={Test}\n}\n@string{ignored="x"}']];
const idx=indexProject(files);
assert.equal(idx.entries.length,8);
assert.equal(idx.warnings.filter(x=>x.issue==='可能重复定义').length,2);
assert.deepEqual(idx.warnings.filter(x=>x.issue==='未发现字面定义').map(x=>x.key),['missing','absent']);
assert.ok(!idx.entries.some(x=>['comment','ignored','ignored2'].includes(x.key)));
assert.equal(searchProject(files,'thm:a').results.length,3);
assert.equal(searchProject(files,'thm:a').results[0].line,1);
assert.throws(()=>searchProject(files,''));
assert.equal(searchProject([['main.tex','x\n'.repeat(201)]],'x').truncated,true);
assert.equal(indexProject([['main.tex','\\label{a}\n'.repeat(4001)]]).truncated,true);
assert.equal(indexProject([['main.tex','\\label{a}\n'.repeat(4001)]]).warnings.length,0);
assert.equal(indexProject([['main.tex','\\nocite{*}\n\\ref{external}']]).warnings.length,1);
assert.equal(indexProject([['main.tex','\\\\label{escaped}']]).entries.length,0);
console.log('Project search, literal label/citation index and resource limits passed.');

const encReplace=new TextEncoder(),decReplace=new TextDecoder();
const makeReplace=(bytes,name)=>({size:bytes.length,name,arrayBuffer:async()=>bytes.buffer});
const originalReplace=makeReplace(encReplace.encode('\uFEFFa\r\na\ra\n'),'a.tex');
const binaryReplace=makeReplace(Uint8Array.of(255),'image.png');
const replacementFiles=new Map([['a.tex',originalReplace],['image.png',binaryReplace]]);
const replaced=await planLiteralReplacement('main.tex','a a',replacementFiles,p=>p.endsWith('.tex'),'a','$&',makeReplace);
assert.equal(replaced.count,5);assert.equal(replaced.source,'$& $&');
assert.deepEqual([...new Uint8Array(await replaced.files.get('a.tex').arrayBuffer())],[...encReplace.encode('\uFEFF$&\r\n$&\r$&\n')]);
assert.equal(replaced.files.get('image.png'),binaryReplace);assert.equal(replacementFiles.get('a.tex'),originalReplace);
assert.equal((await planLiteralReplacement('main.tex','a',replacementFiles,p=>p.endsWith('.tex'),'a','a',makeReplace)).count,0);
assert.equal((await planLiteralReplacement('main.tex','a',replacementFiles,p=>p.endsWith('.tex'),'a','',makeReplace)).source,'');
await assert.rejects(()=>planLiteralReplacement('main.tex','a'.repeat(501),new Map(),()=>true,'a','b',makeReplace),/500/);
await assert.rejects(()=>planLiteralReplacement('main.tex','a',new Map([['bad.tex',binaryReplace]]),()=>true,'a','b',makeReplace),/非 UTF-8/);
await assert.rejects(()=>planLiteralReplacement('main.tex','a',replacementFiles,()=>true,'','b',makeReplace),/查找内容/);
assert.equal(searchProject([['a.tex','a\rb\r\nc']],'c').results[0].line,3);
assert.equal(canUndoProjectReplacement({generation:2,editing:'a.tex'},2,'a.tex'),true);
assert.equal(canUndoProjectReplacement({generation:2,editing:'a.tex'},3,'a.tex'),false);
assert.equal(canUndoProjectReplacement({generation:2,editing:'a.tex'},2,'b.tex'),false);
assert.equal(canUndoProjectReplacement(null,2,null),false);

const navFiles=[
 ['main.tex','\\label{shared}\r\\eqref{shared}\r\n\\nameref{shared}\n\\vref{shared}\n\\citeauthor{shared}\n\\citeyearpar{shared}\n\\footcite[see]{shared}\n% \\cite{shared}\n\\verb|\\ref{shared}|'],
 ['chapters/one.tex','\\Cref{shared,other}\n\\label{Shared}\n\\label{other}'],
 ['refs.bib','@comment{ignored}\r@book{shared,\r title={Book}\r}']
];
const nav=lookupProjectKey(navFiles,'shared');
assert.deepEqual(nav.counts,{label:1,bib:1,reference:4,citation:3});
assert.deepEqual(nav.results.map(x=>x.kind),['label','bib','reference','reference','reference','reference','citation','citation','citation']);
assert.equal(nav.results[1].line,2);
assert.equal(nav.results.find(x=>x.kind==='reference').line,2);
assert.equal(nav.indexTruncated,false);
assert.equal(nav.resultsTruncated,false);
assert.equal(lookupProjectKey(navFiles,'Shared').counts.label,1);
assert.deepEqual(lookupProjectKey(navFiles,'absent').counts,{label:0,bib:0,reference:0,citation:0});
assert.equal(lookupProjectKey(navFiles,' shared ').key,'shared');
for(const key of ['', 'a,b','two keys','\\ref{a}','a%','x'.repeat(241)])assert.throws(()=>lookupProjectKey(navFiles,key),/完整标签/);
const crowded=[['main.tex','\\ref{a}\n'.repeat(300)+'\\cite{a}\n'.repeat(300)],['refs.bib','@book{a,\n title={A}\n}'],['chapter.tex','\\label{a}']];
const many=lookupProjectKey(crowded,'a');
assert.equal(many.results.length,200);
assert.equal(many.resultsTruncated,true);
assert.equal(many.counts.reference,300);
assert.equal(many.counts.citation,300);
assert.equal(many.results.filter(x=>x.kind==='label').length,1);
assert.equal(many.results.filter(x=>x.kind==='bib').length,1);
assert.ok(many.results.some(x=>x.kind==='citation'));
assert.equal(lookupProjectKey([['main.tex','\\ref{a}\n'.repeat(4001)]],'a').indexTruncated,true);
assert.equal(lookupProjectKey([['main.tex','\\ref{a}\n'.repeat(4001)]],'a').counts.reference,4000);
console.log('Project key navigation, namespace separation, newline and limits passed.');


const commented=[['main.tex','\\begin{comment}\r\\label{hidden}\r\\end{comment} example\r\\cite{hidden}\r\\end{comment}\r\\label{visible}\r\\cite{shown}']];
assert.deepEqual(indexProject(commented).entries.map(x=>[x.key,x.line]),[['visible',6],['shown',7]]);
assert.deepEqual(citationInventory(commented).records.map(x=>[x.key,x.line]),[['shown',7]]);
