import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(readFileSync(new URL('./rhmath-bibliography.js',import.meta.url),'utf8'),ctx);
function checkBibliography(a,assert){
 const s="TY  - JOUR\nTI  - Test\n  title\nAU  - Smith, A\nPY  - 2024/01\nDO  - https://doi.org/10.1234/ABC\nJO  - Journal\nER  - \nTY  - GEN\nTI  - test title\nDO  - 10.1234/abc\nER  - ";
 const r=a.parseRIS(s);assert(r.records.length===2);assert(r.records[0].title==="Test title");assert(r.records[0].year===2024);assert(r.records[0].doi==="10.1234/abc");assert(JSON.stringify(r.duplicateDOI)==="[[1,2]]");assert(JSON.stringify(r.repeatedTitle)==="[[1,2]]");assert(JSON.stringify(a.parseRIS(a.exportRIS(r.records)).records)===JSON.stringify(r.records));assert(JSON.stringify(a.parseCSL(JSON.stringify(a.exportCSL(r.records))).records)===JSON.stringify(r.records));
 for(const f of [()=>a.parseRIS("TY  - JOUR\nTI  - A"),()=>a.parseRIS("TI  - A\nER  - "),()=>a.parseCSL("{}"),()=>a.audit([{title:"a",authors:[],doi:"bad"}]),()=>a.audit([{title:"",authors:[]}])]){let ok=false;try{f()}catch{ok=true}assert(ok)}
}
test('RIS 与 CSL JSON 交换',()=>checkBibliography(ctx.RHMathBibliography,v=>assert.ok(v)));
