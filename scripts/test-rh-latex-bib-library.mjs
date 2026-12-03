import assert from 'node:assert/strict';
import {bibliographyLibrary} from '../cloudflare-rh/src/latex-bib-library.mjs';
const sources=[
 ['main.tex','@book{notbib,title={Ignored}}'],
 ['refs/a.bib',String.raw`% @book{fake,title={ignored}}
@string{j = "Journal"}
@comment{ @book{hidden,title={Nested}} }
@preamble{"Text"}
@article
{shared,
 title = {关于 {数学分析} 的研究},
 author = "王小明 and Smith, A.",
 year = 2026,
 journal = {数学学报},
 doi = {10.1234/example}
}
@book(other, title={A book}, publisher={Press}, year="2025")
@book{macro, title=j # "suffix", year=2024}
`],
 ['refs/b.BIB','@book{shared,\r title={Second definition}\r}\r@book{Shared,title={Different case}}']
];
const all=bibliographyLibrary(sources);
assert.equal(all.files,2);
assert.equal(all.entries,5);
assert.equal(all.duplicateKeys,1);
assert.equal(all.unparsed,0);
assert.equal(all.results[0].line,5);
assert.equal(all.results[0].fields.title,'关于 {数学分析} 的研究');
assert.equal(all.results[0].fields.author,'王小明 and Smith, A.');
assert.equal(all.results[0].fields.year,'2026');
assert.equal(all.results[0].fields.doi,'10.1234/example');
assert.equal(all.results[1].type,'book');
assert.equal(all.results[1].fields.publisher,'Press');
assert.equal(all.results[2].metadataLimited,true);
assert.equal(all.results[2].fields.title,undefined);
assert.equal(all.results[3].line,1);
assert.equal(all.results[4].line,4);
assert.deepEqual(bibliographyLibrary(sources,{duplicatesOnly:true}).results.map(x=>x.key),['shared','shared']);
assert.equal(bibliographyLibrary(sources,{query:'SMITH'}).matched,1);
assert.equal(bibliographyLibrary(sources,{query:'数学分析'}).matched,1);
assert.equal(bibliographyLibrary(sources,{query:'2025'}).matched,1);
assert.equal(bibliographyLibrary(sources,{query:'shared'}).matched,3);
assert.equal(bibliographyLibrary(sources,{query:'10.1234'}).matched,1);
assert.equal(bibliographyLibrary(sources,{query:'hidden'}).matched,0);
assert.equal(bibliographyLibrary([['a.bib','@book{ok,title={A}}\n@book{broken,title={B}']]).unparsed,1);
assert.equal(bibliographyLibrary([['a.bib','@book{ok,title={A}}\n@book{broken,title={B}']]).entries,1);
assert.equal(bibliographyLibrary([['a.bib','@book{bad key,title={A}}\n@book{ok,title={B}}']]).entries,1);
assert.equal(bibliographyLibrary([['a.bib','@book{bad key,title={A}}\n@book{ok,title={B}}']]).unparsed,1);
assert.equal(bibliographyLibrary([['a.bib','@book{k,title={'+ 'x'.repeat(300)+'}}']]).results[0].fields.title.length,240);
const many=Array.from({length:205},(_,i)=>'@book{k'+i+',title={A}}').join('\n');
assert.equal(bibliographyLibrary([['many.bib',many]]).matched,205);
assert.equal(bibliographyLibrary([['many.bib',many]]).results.length,200);
assert.equal(bibliographyLibrary([['many.bib',many]]).resultsTruncated,true);
const cap=Array.from({length:10001},(_,i)=>'@book{k'+i+',title={A}}').join('\n');
assert.equal(bibliographyLibrary([['many.bib',cap]]).entries,10000);
assert.equal(bibliographyLibrary([['many.bib',cap]]).truncated,true);
assert.equal(bibliographyLibrary([['huge.bib',' '.repeat(8*1024*1024+1)]]).truncated,true);
assert.throws(()=>bibliographyLibrary(sources,{query:'a\nb'}),/检索词/);
console.log('34 bibliography library assertions passed.');
