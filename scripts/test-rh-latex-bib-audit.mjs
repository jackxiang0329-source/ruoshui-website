import assert from 'node:assert/strict';
import {citationInventory} from '../cloudflare-rh/src/latex-index.js';
import {auditBibliography} from '../cloudflare-rh/src/latex-bib-library.mjs';
const sources=[
 ['main.tex','\\cite[see]{alpha, missing}\r\n\\cite{alpha}\r\\nocite{manual}\n\\label{missing}\n% \\cite{ignored}\n\\verb|\\cite{ignored}|\n\\begin{verbatim}\nexample \\end{verbatim} \\cite{ignored}\n\\end{verbatim}\n\\cite{duplicate}'],
 ['refs.bib','@article\n{alpha,title={A}}\n@book{duplicate,title={D}}\n@book{unused,title={U}}\n@book{Case,title={C}}'],
 ['chapter.tex','\\bibitem{manual}\n\\bibitem[Display]{duplicate}\n\\cite{case}'],
 ['notes.txt','\\cite{notTeX}']
];
const inventory=citationInventory(sources),audit=auditBibliography(sources,inventory);
assert.equal(inventory.files,2);
assert.equal(inventory.records.length,8);
assert.equal(inventory.wildcard,false);
assert.equal(inventory.invalid,0);
assert.equal(inventory.records.find(x=>x.key==='manual'&&x.kind==='citation').line,3);
assert.ok(!inventory.records.some(x=>x.key==='ignored'||x.key==='notTeX'));
assert.deepEqual(audit.counts,{missing:2,duplicate:1,unreferenced:2,resolved:2,unknown:0});
assert.equal(audit.keys,7);
assert.equal(audit.bibEntries,4);
assert.equal(audit.results[0].key,'duplicate');
assert.equal(audit.results[0].definitions,2);
assert.equal(audit.results.find(x=>x.key==='alpha').citations,2);
assert.equal(audit.results.find(x=>x.key==='missing').location.path,'main.tex');
assert.equal(audit.results.find(x=>x.key==='manual').status,'resolved');
assert.deepEqual(auditBibliography(sources,inventory,{filter:'missing'}).results.map(x=>x.key),['case','missing']);
assert.equal(auditBibliography(sources,inventory,{filter:'duplicate'}).matched,1);
const partial=auditBibliography(sources,inventory,{skipped:1});
assert.equal(partial.incomplete,true);
assert.deepEqual(partial.counts,{missing:0,duplicate:1,unreferenced:0,resolved:2,unknown:4});
const wildSources=[...sources,['wild.tex','\\nocite{*}']];
const wild=auditBibliography(wildSources,citationInventory(wildSources));
assert.equal(wild.wildcard,true);
assert.equal(wild.counts.unreferenced,0);
assert.equal(wild.counts.unknown,2);
assert.equal(wild.counts.missing,2);
const broken=[...sources,['bad.bib','@book{bad,title={oops}']];
assert.equal(auditBibliography(broken,citationInventory(broken)).incomplete,true);
assert.equal(auditBibliography(broken,citationInventory(broken)).counts.missing,0);
const malformed=[...sources,['bad.tex','\\cite{two words}']];
assert.equal(citationInventory(malformed).invalid,1);
assert.equal(auditBibliography(malformed,citationInventory(malformed)).counts.unreferenced,0);
assert.equal(citationInventory([['main.tex','\\label{x}\n'.repeat(11000)+'\\cite{y}']]).records.length,1);
const capped=[['main.tex','\\cite{a}\n'.repeat(10001)]];
assert.equal(citationInventory(capped).truncated,true);
assert.equal(citationInventory(capped).records.length,10000);
assert.equal(auditBibliography(capped,citationInventory(capped)).counts.unknown,1);
const many=[['many.bib',Array.from({length:205},(_,i)=>'@book{k'+i+',title={T}}').join('\n')]];
const large=auditBibliography(many,citationInventory(many));
assert.equal(large.matched,205);
assert.equal(large.results.length,200);
assert.equal(large.resultsTruncated,true);
assert.throws(()=>auditBibliography(sources,inventory,{filter:'bogus'}),/参数/);
assert.throws(()=>auditBibliography(sources,inventory,{skipped:-1}),/参数/);
console.log('35 bibliography relationship audit assertions passed.');
