// Conservative lexical inventory of explicitly categorized Lean source declarations.
// This is not a Lean parser, elaborator, proof checker, or independent research-status review.
import assert from "node:assert/strict";
export function maskLean(source){
 const chars=source.split("");let i=0,depth=0,string=false,escaped=false,line=false;
 const blank=j=>{if(chars[j]!=="\n"&&chars[j]!=="\r")chars[j]=" "};
 while(i<source.length){
  const c=source[i],pair=source.slice(i,i+2);
  if(line){if(c==="\n"){line=false;i++;continue}blank(i++);continue}
  if(depth){if(pair==="/-"){blank(i);blank(i+1);depth++;i+=2}else if(pair==="-/"){blank(i);blank(i+1);depth--;i+=2}else blank(i++);continue}
  if(string){blank(i++);if(escaped)escaped=false;else if(c==="\\")escaped=true;else if(c==='"')string=false;continue}
  if(c==="«"){const end=source.indexOf("»",i+1);if(end>=0){i=end+1;continue}}
  if(pair==="/-"){blank(i);blank(i+1);depth=1;i+=2;continue}
  if(pair==="--"){blank(i);blank(i+1);line=true;i+=2;continue}
  if(c==='"'){blank(i++);string=true;continue}
  i++;
 }
 return chars.join("");
}
function endAttribute(code,start){
 let depth=1;
 for(let i=start+2;i<code.length;i++){if(code[i]==="[")depth++;else if(code[i]==="]"&&--depth===0)return i+1}
 return -1;
}
export function scanDeclarations(source){
 const code=maskLean(source),rows=[],seen=new Set();
 const re=/^[ \t]*@\[/gm;
 for(const m of code.matchAll(re)){
  let start=m.index+m[0].lastIndexOf("@["),end=start,attrs=[];
  while(code.slice(end,end+2)==="@["){
   const next=endAttribute(code,end);if(next<0)break;
   attrs.push(code.slice(end+2,next-1));end=next;
   while(/\s/.test(code[end]||""))end++;
  }
  if(!attrs.length)continue;
  const categories=attrs.flatMap(a=>[...a.matchAll(/(?:^|,)\s*category\s+(research\s+(?:open|solved)|test|textbook|undergraduate|graduate)(?=\s*(?:,|$))/g)].map(x=>x[1].replace(/\s+/g," ")));
  if(!categories.length||new Set(categories).size!==1)continue;
  const match=code.slice(end).match(/^(?:(?:private|protected|public|noncomputable|unsafe|partial|local|scoped)\s+)*(theorem|lemma)\s+(«[^»\n]+»|[^\s:({\[\]»]+)/);
  if(!match)continue;
  const line=code.slice(0,end+match[0].indexOf(match[1])).split("\n").length;
  const name=match[2],key=line+":"+name;
  if(seen.has(key))continue;seen.add(key);
  const category=categories[0],ams=[...new Set(attrs.flatMap(a=>[...a.matchAll(/(?:^|,)\s*AMS\s+([0-9]+(?:\s+[0-9]+)*)/g)].flatMap(x=>x[1].trim().split(/\s+/))))];
  rows.push({name,kind:match[1],line,category,ams,verification:"not-checked"});
 }
 return rows.sort((a,b)=>a.line-b.line||a.name.localeCompare(b.name));
}
export function declarationCounts(rows){
 const counts={total:rows.length,researchOpen:0,researchSolved:0,other:0};
 for(const r of rows){if(r.category==="research open")counts.researchOpen++;else if(r.category==="research solved")counts.researchSolved++;else counts.other++}
 return counts;
}
export function testDeclarationScanner(){
 const example=['/- @[category research open] theorem hidden : True := sorry /- nested -/ -/','def txt := "@[category research open] theorem hidden2 : True"','@[category research open, question, AMS 11 5]','theorem real.one : True := by sorry','@[category research solved, AMS 52, formal_proof using lean4 at',' "https://example.org/[x]"]','lemma real.two : True := by sorry','@[category test, AMS 11] theorem check : True := by trivial','@[category research open]','def notTheorem := 1','theorem uncategorized : True := by sorry','-- @[category research solved] theorem nope : True'].join("\n");
 const r=scanDeclarations(example);
 assert.deepEqual(r.map(x=>[x.name,x.line,x.category]),[["real.one",4,"research open"],["real.two",7,"research solved"],["check",8,"test"]]);
 assert.deepEqual(r[0].ams,["11","5"]);
 assert.deepEqual(declarationCounts(r),{total:3,researchOpen:1,researchSolved:1,other:1});
 assert.ok(r.every(x=>x.verification==="not-checked"));
 console.log("Lean source declaration lexical inventory checks passed");
}
