import assert from "node:assert/strict";
import {opaqueBlockEnd,isProjectTextPath,searchProject,planProjectReplacement,PROJECT_SEARCH_MAX_FILE_BYTES,PROJECT_SEARCH_MAX_TOTAL_BYTES,PROJECT_SEARCH_MAX_RESULTS} from "./project-search.mjs";
const enc = new TextEncoder();
const bytes = text => enc.encode(text);

const files = new Map([
  ["main.tex", bytes("Saved main marker\n")],
  ["sections/proof.tex", bytes("第一行\r\n利用等差数列的反向求和\r\n两边除以 2。\n\\ref{thm:sum}\n")],
  ["references.bib", bytes("@book{Knuth1984, title={The TeXbook}}\n")],
  ["image.png", Uint8Array.of(0,255,1)],
  ["bad.tex", Uint8Array.of(0xff,0xfe)],
  ["large.tex", new Uint8Array(PROJECT_SEARCH_MAX_FILE_BYTES + 1)]
]);

let result = searchProject(files,"main.tex","Unsaved AlphaMarker\n", "AlphaMarker");
assert.equal(result.results.length,1);
assert.equal(result.results[0].path,"main.tex");
assert.equal(result.results[0].line,1);
assert.equal(result.results[0].offset,8);
assert.equal(result.scannedFiles,3);
assert.equal(result.skippedFiles,2);
result = searchProject(files,"main.tex","Unsaved AlphaMarker\n", "alphamarker");
assert.equal(result.results.length,0); // The UI explicitly documents case-sensitive matching.
result = searchProject(files,"main.tex","x".repeat(PROJECT_SEARCH_MAX_FILE_BYTES + 1), "Saved");
assert.equal(result.results.length,0);
assert.equal(result.skippedFiles,3);

result = searchProject(files,"main.tex","Unsaved AlphaMarker\n", "反向求和");
assert.equal(result.results.length,1);
assert.equal(result.results[0].path,"sections/proof.tex");
assert.equal(result.results[0].line,2);
assert.equal(result.results[0].column,8);
assert.equal(result.results[0].offset,12);

result = searchProject(files,"main.tex","", "\\ref{thm:sum}");
assert.equal(result.results.length,1);
assert.equal(result.results[0].path,"sections/proof.tex");
assert.equal(result.results[0].line,4);

result = searchProject(files,"main.tex","", "Knuth1984");
assert.equal(result.results[0].path,"references.bib");

const literal = new Map([["main.tex",bytes("a+b a+b aab") ]]);
assert.equal(searchProject(literal,"","", "a+b").results.length,2);

const many = new Map([["many.tex",bytes("x ".repeat(PROJECT_SEARCH_MAX_RESULTS + 20))]]);
result = searchProject(many,"","", "x");
assert.equal(result.results.length,PROJECT_SEARCH_MAX_RESULTS);
assert.equal(result.truncated,true);

const oversized = new Map([["a.tex",new Uint8Array(PROJECT_SEARCH_MAX_TOTAL_BYTES + 1)],["b.tex",bytes("keep") ]]);
result = searchProject(oversized,"","", "keep");
assert.equal(result.results.length,1);
assert.equal(result.skippedFiles,1);

for (const query of ["","   ","a".repeat(121),"one\ntwo","\0"]) {
  assert.throws(()=>searchProject(files,"","",query),/请输入/);
}
assert.throws(()=>searchProject([],"","", "x"),/工程搜索数据无效/);
console.log("Bounded project-wide literal search, unsaved buffer, Unicode, CRLF offsets, binary/invalid UTF-8, size and result limits passed.");

// Configuration and bibliography style sources must be searchable and navigable.
for(const path of ["latex/local.cfg","local.DEF","style.bbx","language.lbx","refs.cbx"])assert.equal(isProjectTextPath(path),true);
for(const path of ["png","folder.tex/image","image.png","noext"])assert.equal(isProjectTextPath(path),false);
const mixed=new Map([["settings.cfg",bytes("first\rsecond\r\nthird\nfourth marker")]]);
const match=searchProject(mixed,"","","marker").results[0];
assert.equal(match.line,4);assert.equal(match.column,8);assert.equal(match.offset,27);assert.equal(match.match,"marker");
assert.equal(searchProject(mixed,"","","second").results[0].line,2);

const replacementInput=new Map([
 ["main.tex",bytes("\uFEFF\\ref{old}\r\n\\label{old}\r中文 old\n")],
 ["sections/proof.tex",bytes("\\ref{old}\n")],
 ["image.png",Uint8Array.of(0,255)]
]);
const replacementPlan=planProjectReplacement(replacementInput,"old","$&新");
assert.equal(replacementPlan.count,4);
assert.equal(replacementPlan.changes.size,2);
const preserveDecoder=new TextDecoder("utf-8",{ignoreBOM:true});
assert.equal(preserveDecoder.decode(replacementPlan.changes.get("main.tex")),"\uFEFF\\ref{$&新}\r\n\\label{$&新}\r中文 $&新\n");
assert.equal(preserveDecoder.decode(replacementPlan.changes.get("sections/proof.tex")),"\\ref{$&新}\n");
assert.equal(preserveDecoder.decode(replacementInput.get("main.tex")),"\uFEFF\\ref{old}\r\n\\label{old}\r中文 old\n");
assert.equal(replacementPlan.changes.has("image.png"),false);
assert.equal(planProjectReplacement(replacementInput,"old","old").count,0);
assert.equal(planProjectReplacement(replacementInput,"absent","x").count,0);
assert.equal(preserveDecoder.decode(planProjectReplacement(new Map([["main.tex",bytes("a+b a+b")]]),"a+b","").changes.get("main.tex"))," ");
assert.throws(()=>planProjectReplacement(new Map([["bad.tex",Uint8Array.of(255)],["main.tex",bytes("old")]]),"old","new"),/拒绝|部分替换/);
assert.throws(()=>planProjectReplacement(new Map([["main.tex",bytes("x ".repeat(501))]]),"x","y"),/500/);
assert.throws(()=>planProjectReplacement(replacementInput,"old","a\nb"),/240/);
assert.throws(()=>planProjectReplacement(replacementInput,"old","x".repeat(241)),/240/);
assert.throws(()=>planProjectReplacement(new Map([["main.tex",bytes("x".repeat(PROJECT_SEARCH_MAX_FILE_BYTES))]]),"x".repeat(120),"a"),/500/);


// Publication source files are editable; actual binary fonts remain untouched.
for(const path of ["字体/中文.fd","settings.json","refs.bbx","language.lbx","class.clo","local.ldf","refs.dbx"])assert.equal(isProjectTextPath(path),true);
for(const path of ["font.otf","font.ttf","font.woff2","image.pdf","font.fd/image.png"])assert.equal(isProjectTextPath(path),false);
const fonts=new Map([["字体/中文.fd",bytes("第一行\r字体设置")],["font.otf",bytes("字体设置")],["refs.bbx",bytes("字体设置")]]);
assert.deepEqual(searchProject(fonts,"","","字体设置").results.map(r=>r.path).sort(),["refs.bbx","字体/中文.fd"].sort());
assert.equal(planProjectReplacement(fonts,"字体设置","字体定义").changes.has("font.otf"),false);


for(const sep of ['\r','\r\n','\n']){
 const src='\\begin{verbatim}'+sep+'example \\end{verbatim}'+sep+'\\end{verbatim}'+sep+'after';
 assert.equal(src.slice(opaqueBlockEnd(src,'\\begin{verbatim}'.length,'verbatim')),'after');
}
assert.equal(opaqueBlockEnd('opening\nnot closed',7,'comment'),18);
