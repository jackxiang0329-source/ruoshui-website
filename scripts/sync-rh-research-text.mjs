// Source excerpts only, with original attribution. No claim of full statements or translation.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir,mkdtemp,rm,readdir} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {spawnSync} from "node:child_process";
const revision="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93";
const origin="https://github.com/lefttosolve2/open-math-agents";
const inputs=[["extra2.json","a33e4e9b343c96ce37932644722ab4da95956c77"],["extra3.json.gz","7668ef6da2e272c866a4a99fba4a81da7de9c635"]];
const output="cloudflare-rh/public/open-math-text";
const hash=s=>createHash("sha256").update(s).digest("hex");
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const licenseUrl="https://creativecommons.org/licenses/by-sa/4.0/";
const text=(x,max)=>typeof x==="string"&&x.trim()&&x.length<=max?x.trim():null;
const bucket=(kind,id)=>kind+"-"+String(Number(id.replace(/^A/,""))%64).padStart(2,"0")+".json";
function convert(extra,mo){
 const records=new Map(),skipped={mo:0,oeis:0};
 function add(kind,id,title,body,authors,date){
  const key=kind+":"+id;if(records.has(key))throw Error("Duplicate "+key);
  records.set(key,{kind,id,title,body,authors,date,license:"CC BY-SA 4.0",licenseUrl,source:kind==="mo"?"https://mathoverflow.net/questions/"+id:"https://oeis.org/"+id,sourceHash:hash(body),scope:"excerpt",translationStatus:"not-translated",reviewStatus:"unreviewed",snapshot:origin+"/blob/"+revision+"/data/"+(kind==="mo"?"extra3.json.gz":"extra2.json"),changes:"Source snapshot excerpt; formatting simplified and possibly truncated by upstream. No independent mathematical status review."});
 }
 for(const row of mo.rows){
  const [id,title]=row,date=row[7],author=row[8],body=row[9];
  if(!Number.isSafeInteger(id)||id<1)throw Error("Invalid MO ID");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||"")||date<"2018-05-02"||!text(author,500)||!text(title,1000)||!text(body,5000)){skipped.mo++;continue}
  add("mo",String(id),title,body,[author],date);
 }
 for(const row of extra.rows){
  if(!extra.sources[row[2]]?.startsWith("OEIS conjectures"))continue;
  const id=String(row[5]).match(/^https:\/\/oeis\.org\/(A\d{6})\/?$/)?.[1];
  const authors=Array.isArray(row[6])?row[6].filter(x=>text(x,500)):[];
  if(!id||!text(row[1],1000)||!text(row[4],5000)||!authors.length){skipped.oeis++;continue}
  add("oeis",id,row[1],row[4],["OEIS Foundation",...new Set(authors)],null);
 }
 return {records,skipped};
}
function validate(row){
 assert.ok(row.kind==="mo"&&/^[1-9]\d*$/.test(row.id)||row.kind==="oeis"&&/^A\d{6}$/.test(row.id));
 assert.equal(row.source,row.kind==="mo"?"https://mathoverflow.net/questions/"+row.id:"https://oeis.org/"+row.id);
 assert.ok(text(row.title,1000)&&text(row.body,5000)&&Array.isArray(row.authors)&&row.authors.length&&row.authors.every(x=>text(x,500)));
 assert.equal(row.license,"CC BY-SA 4.0");assert.equal(row.licenseUrl,licenseUrl);assert.equal(row.scope,"excerpt");assert.equal(row.sourceHash,hash(row.body));assert.equal(row.reviewStatus,"unreviewed");assert.equal(row.translationStatus,"not-translated");
}
if(process.argv.includes("--self-test")){
 const d=convert({sources:["OEIS conjectures"],rows:[["","A title",0,[],"conjecture text","https://oeis.org/A000001",["Contributor"]]]},{rows:[[1,"Test",[],[],3,5,0,"2020-01-01","Author","Research excerpt"],[2,"Old",[],[],3,5,0,"2010-01-01","Author","Old content"]]});
 assert.equal(d.records.size,2);assert.equal(d.skipped.mo,1);for(const r of d.records.values())validate(r);
 assert.equal(bucket("oeis","A000001"),"oeis-01.json");assert.throws(()=>validate({...d.records.get("mo:1"),body:"tampered"}));console.log("Licensed research text fixture passed");process.exit(0);
}
if(process.argv.includes("--verify")){
 const manifest=JSON.parse(await readFile(join(output,"manifest.json"),"utf8"));assert.equal(manifest.revision,revision);
 const seen=new Set(),counts={mo:0,oeis:0};
 const names=(await readdir(output)).filter(x=>/^(mo|oeis)-\d{2}\.json$/.test(x));
 assert.equal(names.length,manifest.shards);
 for(const name of names){const a=JSON.parse(await readFile(join(output,name),"utf8"));for(const row of a){validate(row);assert.equal(bucket(row.kind,row.id),name);const key=row.kind+":"+row.id;assert.ok(!seen.has(key));seen.add(key);counts[row.kind]++}}
 assert.deepEqual(counts,manifest.counts);assert.equal(seen.size,manifest.total);console.log("RESEARCH_TEXT_VERIFIED "+JSON.stringify(manifest));process.exit(0);
}
const temp=await mkdtemp(join(tmpdir(),"rh-text-"));
try{
 const data=[];
 for(const [name,sha] of inputs){const f=join(temp,name);const p=spawnSync("curl",["--fail","--location","--silent","--show-error","--retry","3","--max-time","240","--max-filesize","40000000","https://raw.githubusercontent.com/lefttosolve2/open-math-agents/"+revision+"/data/"+name,"-o",f],{stdio:"inherit"});if(p.status!==0)throw Error("download failed");const bytes=await readFile(f);if(blob(bytes)!==sha)throw Error("snapshot hash mismatch");data.push(JSON.parse((name.endsWith(".gz")?gunzipSync(bytes,{maxOutputLength:150000000}):bytes).toString("utf8")))}
 const d=convert(...data),shards=new Map(),counts={mo:0,oeis:0};
 const links=JSON.parse(await readFile("cloudflare-rh/public/open-math-research-links.json","utf8")),allowed=new Set(links.rows.map(([k,id])=>k+":"+id));
 for(const [key,row] of d.records){validate(row);assert.ok(allowed.has(key),key);counts[row.kind]++;const name=bucket(row.kind,row.id);if(!shards.has(name))shards.set(name,[]);shards.get(name).push(row)}
 if(d.records.size<10000)throw Error("Insufficient eligible source text");
 await mkdir(output,{recursive:true});
 for(const [name,rows] of shards){rows.sort((a,b)=>a.id.localeCompare(b.id));await writeFile(join(output,name),JSON.stringify(rows)+"\n")}
 const manifest={schema:1,revision,total:d.records.size,counts,skipped:d.skipped,shards:shards.size,scope:"licensed source excerpts; not full statements; no translations or proof validation claimed",license:"CC BY-SA 4.0",licenseUrl,attribution:"Original MathOverflow authors and OEIS Foundation/contributors; individual source links and author credits in each record.",source:origin};
 await writeFile(join(output,"manifest.json"),JSON.stringify(manifest)+"\n");console.log("RESEARCH_TEXT_IMPORTED "+JSON.stringify(manifest));
}finally{await rm(temp,{recursive:true,force:true})}
