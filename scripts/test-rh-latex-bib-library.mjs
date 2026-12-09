import assert from 'node:assert/strict';
import {bibliographyLibrary,planBibFieldEdit,planBibAppend,planBibKeyRename} from '../cloudflare-rh/src/latex-bib-library.mjs';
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


const raw='\uFEFF% untouched\r\n@article{unique,\r\n  title = {旧题名},\n  author = "Old Author",\r  year = 2024,\r\n  doi = {10.1234/a},\r\n  note = {保留 {嵌套} 字段},\r\n}\r\n@book{other,title={旧题名}}\r\n';
const editSources=[['refs.bib',raw],['other.bib','@book{Unique,title={Case sensitive}}']];
const target={path:'refs.bib',key:'unique',line:2,field:'title',value:'新题名'};
const plan=planBibFieldEdit(editSources,target);
assert.equal(plan.source,raw.replace('title = {旧题名}','title = {新题名}'));
assert.equal(plan.before,'旧题名');
assert.equal(plan.after,'新题名');
assert.equal(plan.changed,true);
assert.equal(plan.path,'refs.bib');
assert.equal(plan.source.charCodeAt(0),0xfeff);
assert.equal(editSources[0][1],raw);
assert.equal(planBibFieldEdit(editSources,{...target,value:'旧题名'}).changed,false);
assert.equal(planBibFieldEdit(editSources,{...target,field:'author',value:'新作者'}).source,raw.replace('"Old Author"','"新作者"'));
assert.equal(planBibFieldEdit(editSources,{...target,field:'year',value:'2026'}).source,raw.replace('year = 2024','year = 2026'));
assert.throws(()=>planBibFieldEdit(editSources,{...target,field:'year',value:'not numeric'}),/数值/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,field:'publisher'}),/简单字面|新字段/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,field:'publisher',value:'出版社'}),/简单字面/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,field:'key'}),/无效/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,line:3}),/位置/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,path:'other.bib'}),/位置/);
assert.throws(()=>planBibFieldEdit(editSources,{...target,key:'missing'}),/不存在/);
assert.throws(()=>planBibFieldEdit([...editSources,['dup.bib','@book{unique,title={Duplicate}}']],target),/重复/);
assert.throws(()=>planBibFieldEdit([...editSources,['broken.bib','@book{broken,title={X}']],target),/不完整/);
assert.throws(()=>planBibFieldEdit([['refs.bib','\n@book{unique,title={A},TITLE={B}}']],target),/简单字面/);
assert.throws(()=>planBibFieldEdit([['refs.bib','\n@book{unique,title={A},note=macro}']],target),/简单字面/);
assert.throws(()=>planBibFieldEdit([['refs.bib','\n@book{unique,title={A} # "B"}']],target),/简单字面/);
assert.throws(()=>planBibFieldEdit([['refs.bib','\n@book{unique,title={A {B}}}']],target),/简单字面/);
for(const value of ['','   ','a\nb','a{b}','a\\b','a#b','a%b','a"b','x'.repeat(241)])assert.throws(()=>planBibFieldEdit(editSources,{...target,value}),/新字段/);
assert.equal(planBibFieldEdit([['refs.bib','\n@book(unique,title="Old",year=2026)']],target).source,'\n@book(unique,title="新题名",year=2026)');
assert.equal(bibliographyLibrary([['refs.bib',plan.source]]).results[0].fields.title,'新题名');
console.log('34 bibliography field editing assertions passed.');


const appendDraft={path:'refs.bib',key:'new2026',type:'article',fields:{author:'王明 and Zhang, A.',title:'数学分析研究',journal:'数学学报',year:'2026',volume:'12',number:'2',pages:'1--20',doi:'10.1234/example'}};
const appended=planBibAppend(editSources,appendDraft);
assert.equal(appended.created,false);
assert.equal(appended.path,'refs.bib');
assert.equal(appended.key,'new2026');
assert.equal(appended.type,'article');
assert.ok(appended.source.startsWith(raw+'\r\n\r\n'));
assert.equal(appended.source,raw+'\r\n\r\n'+appended.entry);
assert.ok(appended.entry.includes('  author = {王明 and Zhang, A.},\r\n'));
assert.ok(appended.entry.includes('  pages = {1--20},\r\n'));
assert.equal(editSources[0][1],raw);
assert.equal(bibliographyLibrary([['refs.bib',appended.source]],{query:'数学分析研究'}).matched,1);
const fresh=planBibAppend([],{...appendDraft,path:'new.bib'});
assert.equal(fresh.created,true);
assert.equal(fresh.source,fresh.entry);
assert.ok(fresh.entry.startsWith('@article{new2026,\n'));
assert.equal(planBibAppend([['refs.bib','\uFEFF']],appendDraft).source,'\uFEFF'+fresh.entry);
assert.ok(planBibAppend([['refs.bib','% comment without newline']],appendDraft).source.startsWith('% comment without newline\n\n@article'));
assert.ok(planBibAppend([['refs.bib','@book{a,title={A}}\r']],appendDraft).entry.includes('\r  title'));
assert.equal(planBibAppend([], {...appendDraft,type:'book',fields:{author:'A',title:'T',publisher:'P',year:'2026'}}).type,'book');
assert.equal(planBibAppend([], {...appendDraft,type:'inproceedings',fields:{author:'A',title:'T',booktitle:'C',year:'2026'}}).type,'inproceedings');
assert.equal(planBibAppend([], {...appendDraft,type:'phdthesis',fields:{author:'A',title:'T',school:'S',year:'2026'}}).type,'phdthesis');
assert.equal(planBibAppend([], {...appendDraft,type:'misc',fields:{title:'T'}}).type,'misc');
assert.throws(()=>planBibAppend(editSources,{...appendDraft,key:'unique'}),/已存在/);
assert.throws(()=>planBibAppend([...editSources,['refs.bib','']],appendDraft),/身份/);
assert.throws(()=>planBibAppend([['broken.bib','@book{bad,title={A}']],appendDraft),/不完整/);
assert.throws(()=>planBibAppend([['large.bib',cap]],appendDraft),/不完整/);
assert.throws(()=>planBibAppend([['full.bib',cap.slice(0,cap.lastIndexOf('\n'))]],appendDraft),/上限/);
assert.throws(()=>planBibAppend([['large.bib',' '.repeat(8*1024*1024)]],appendDraft),/追加后/);
assert.throws(()=>planBibAppend([], {...appendDraft,path:'main.tex'}),/目标文件/);
assert.throws(()=>planBibAppend([], {...appendDraft,type:'constructor'}),/类型/);
for(const key of ['','中文键','a b','a,b','a{b}','x'.repeat(121)])assert.throws(()=>planBibAppend([], {...appendDraft,key}),/文献键/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{title:'T'}}),/必填/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{...appendDraft.fields,year:'26'}}),/四位/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{...appendDraft.fields,unknown:'X'}}),/不支持/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{...appendDraft.fields,title:'A\\textbf{B}'}}),/普通单行/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{...appendDraft.fields,title:'A\nB'}}),/普通单行/);
assert.throws(()=>planBibAppend([], {...appendDraft,fields:{...appendDraft.fields,title:'x'.repeat(241)}}),/普通单行/);
console.log('40 bibliography append assertions passed.');


const oldKey='math.old+2026',newKey='math.new+2026';
const bibRenameRaw='\uFEFF% keep\r\n@article \r\n{  '+oldKey+' ,\r title = {Title},\n year = 2026\r\n}\r\n@book{'+oldKey+'-suffix,title={Other}}';
const texRenameRaw='\\cite[see][p. 2]{ '+oldKey+' , another }\\r\\n'.replace('\\r\\n','\r\n')+'\\parencite*{'+oldKey+'}\n\\cite{'+oldKey+'-suffix}\r\\nocite{'+oldKey+'}';
const renameSources=[['main.tex',texRenameRaw],['refs.bib',bibRenameRaw],['chapter.tex','\\textcite{'+oldKey+'}'],['notes.txt','untouched']];
const rename=planBibKeyRename(renameSources,{oldKey,newKey});
assert.equal(rename.citations,4);
assert.equal(rename.definitionPath,'refs.bib');
assert.equal(rename.changes.length,3);
assert.equal(rename.changes[0].source,texRenameRaw.replace(' '+oldKey+' ',' '+newKey+' ').replace('\\parencite*{'+oldKey+'}','\\parencite*{'+newKey+'}').replace('\\nocite{'+oldKey+'}','\\nocite{'+newKey+'}'));
assert.equal(rename.changes[1].source,bibRenameRaw.replace('{  '+oldKey+' ,','{  '+newKey+' ,'));
assert.equal(rename.changes[1].source.charCodeAt(0),0xfeff);
assert.equal(rename.changes[2].source,'\\textcite{'+newKey+'}');
assert.equal(renameSources[0][1],texRenameRaw);
assert.equal(planBibKeyRename([['refs.bib',bibRenameRaw]],{oldKey,newKey}).citations,0);
assert.equal(bibliographyLibrary([['refs.bib',rename.changes[1].source]],{query:newKey}).matched,1);
for(const text of ['% \\cite{'+oldKey+'}','\\verb|\\cite{'+oldKey+'}|','\\begin{verbatim}\n\\cite{'+oldKey+'}\n\\end{verbatim}','\\\\cite{'+oldKey+'}','\\cites{'+oldKey+'}{other}','\\cite{'+oldKey+',\\foo}','\\cite{\n'+oldKey+'}','\\bibitem{'+oldKey+'}','\\ref{'+oldKey+'}','\\cite{'+oldKey.toUpperCase()+'}','\\cite{'+oldKey+',*}','\\cite[see '+oldKey+']{another}']){
 assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['main.tex',text]],{oldKey,newKey}),/未支持/);
}
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['main.tex','\\cite{'+newKey.toUpperCase()+'}']],{oldKey,newKey}),/新键/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['cross.bib','@book{other,crossref={'+oldKey+'}}']],{oldKey,newKey}),/未支持/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['notes.txt',oldKey]],{oldKey,newKey}),/未支持/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['dup.bib','@book{'+oldKey.toUpperCase()+',title={A}}']],{oldKey,newKey}),/重复/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['dup.bib','@book{'+newKey+',title={A}}']],{oldKey,newKey}),/已存在/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['bad.bib','@book{bad,title={A}']],{oldKey,newKey}),/不完整/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['refs.bib','']],{oldKey,newKey}),/身份/);
assert.throws(()=>planBibKeyRename(renameSources,{oldKey,newKey:oldKey.toUpperCase()}),/不同/);
assert.throws(()=>planBibKeyRename(renameSources,{oldKey,newKey:'bad key'}),/安全/);
assert.throws(()=>planBibKeyRename(renameSources,{oldKey:'missing',newKey}),/不存在/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['main.tex',('\\cite{'+oldKey+'}\n').repeat(500)]],{oldKey,newKey}),/499/);
assert.throws(()=>planBibKeyRename([['refs.bib',bibRenameRaw],['main.tex',' '.repeat(1024*1024+1)]],{oldKey,newKey}),/容量/);
console.log('Bibliography key rename assertions passed.');

const longDoi='a'.repeat(250);
const doiSources=[['one.bib','@article{a,doi={10.1234/Example},title={First}}\n@article{b,doi="https://doi.org/10.1234/example"}\n@article{c,doi={doi: 10.1234/EXAMPLE}}\n@article{d,doi={10.1234/other}}\n@article{d,doi={10.1234/another}}'],['two.bib','@article{e,doi={http://dx.doi.org/10.1234/Example}}\n@article{long1,doi={10.1234/'+longDoi+'x}}\n@article{long2,doi={10.1234/'+longDoi+'y}}\n@article{bad1,doi={10.1234/bad%20}}\n@article{bad2,doi={10.1234/bad%20}}\n@article{macro,doi={10.1234/example} # "suffix"}\n@article{ambiguous,doi={10.1234/example},DOI={10.1234/other}}']];
const doiAll=bibliographyLibrary(doiSources),doiOnly=bibliographyLibrary(doiSources,{doiDuplicatesOnly:true}),keyOnly=bibliographyLibrary(doiSources,{duplicatesOnly:true});
assert.equal(doiAll.duplicateDOIs,1);
assert.equal(doiAll.duplicateKeys,1);
assert.equal(doiOnly.matched,4);
assert.deepEqual(doiOnly.results.map(x=>x.key),['a','b','c','e']);
assert.deepEqual(doiOnly.results.map(x=>x.doiDuplicateCount),[4,4,4,4]);
assert.deepEqual(keyOnly.results.map(x=>x.key),['d','d']);
assert.equal(doiAll.results.find(x=>x.key==='long1').normalizedDoi,'10.1234/'+longDoi+'x');
assert.equal(doiAll.results.find(x=>x.key==='long2').doiDuplicateCount,1);
for(const key of ['macro','ambiguous','bad1'])assert.equal(doiAll.results.find(x=>x.key===key).normalizedDoi,'');
assert.equal(bibliographyLibrary(doiSources,{doiDuplicatesOnly:true,query:'First'}).matched,1);
assert.equal(bibliographyLibrary(doiSources,{doiDuplicatesOnly:true,duplicatesOnly:true}).matched,0);
assert.equal(bibliographyLibrary([['a.bib','@book{a,doi={10.1234/x}}\n@book{b,doi={10.1234/x}']]).unparsed,1);
console.log('独立 DOI 重复筛查14项回归通过。');


// Literal metadata candidates include missing DOI; conflicts are not identity assertions.
{
 const long='A'.repeat(250),rows=[
 ['a','A study','Smith, A. and 王小明','2024',''],
 ['b','a  study','smith, a. and 王小明','2024','10.1234/a'],
 ['c','A STUDY','Smith, A. and 王小明','2024','10.1234/b'],
 ['d','A study','Smith, A. and 王小明','2025',''],
 ['e','A study','王小明 and Smith, A.','2024',''],
 ['f',long+'x','Smith','2024',''],
 ['g',long+'y','Smith','2024',''],
 ['h','A study','Smith, A. and 王小明','',''],
 ['i','A {study}','Smith, A. and 王小明','2024',''],
 ['j','Café','A','2023',''],
 ['k','Cafe\u0301','A','2023','']
 ];
 const raw=rows.map(([key,title,author,year,doi])=>'@article{'+key+',title={'+title+'},author={'+author+'},year={'+year+'}'+(doi?',doi={'+doi+'}':'')+'}').join('\n');
 const src=[['a.bib',raw],['b.bib','@article{macro,title={A study},author={Smith, A. and 王小明},year=2024,journal=j}']];
 const all=bibliographyLibrary(src),hits=bibliographyLibrary(src,{metadataDuplicatesOnly:true});
 assert.equal(all.duplicateMetadata,2);
 assert.equal(all.metadataDoiConflicts,1);
 assert.equal(hits.matched,5);
 assert.deepEqual(hits.results.map(r=>r.key),['a','b','c','j','k']);
 assert.deepEqual(hits.results.map(r=>r.metadataDuplicateCount),[3,3,3,2,2]);
 assert.deepEqual(hits.results.map(r=>r.metadataDoiConflict),[true,true,true,false,false]);
 assert.equal(all.duplicateDOIs,0);
 assert.equal(all.results.find(r=>r.key==='f').metadataDuplicateCount,1);
 assert.equal(all.results.find(r=>r.key==='g').metadataDuplicateCount,1);
 assert.equal(all.results.find(r=>r.key==='h').metadataDuplicateCount,0);
 assert.equal(all.results.find(r=>r.key==='i').metadataDuplicateCount,0);
 assert.equal(all.results.find(r=>r.key==='macro').metadataDuplicateCount,0);
 assert.equal(bibliographyLibrary(src,{metadataDuplicatesOnly:true,query:'Café'}).matched,1);
 assert.equal(bibliographyLibrary(src,{metadataDuplicatesOnly:true,doiDuplicatesOnly:true}).matched,0);
 assert.equal(Object.hasOwn(hits.results[0],'metadataKey'),false);
 assert.equal(src[0][1],raw);
 console.log('字面题名作者年份候选重复16项回归通过');
}
