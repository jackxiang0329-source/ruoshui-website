// Factual source identifiers only. Do not redistribute source statements or abstracts.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdtemp,rm,rename} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {spawnSync} from "node:child_process";
const revision="8a101c5fad18e9e9a9f57880e9d725ab7a7cfe93";
const origin="https://github.com/lefttosolve2/open-math-agents";
const inputs=[{name:"extra2.json",blob:"a33e4e9b343c96ce37932644722ab4da95956c77"},{name:"extra3.json.gz",blob:"7668ef6da2e272c866a4a99fba4a81da7de9c635"}];
const sha=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const arxiv=/^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})$/;
function extract(extra,mo){
 if(!Array.isArray(extra.sources)||!Array.isArray(extra.rows)||!Array.isArray(mo.rows))throw Error("Unexpected source shape");
 const rows=new Map(),counts={mo:0,oeis:0,arxiv:0};
 function add(kind,id){
  const key=kind+":"+id;
  if(!rows.has(key)){rows.set(key,[kind,id]);counts[kind]++}
 }
 for(const row of mo.rows){const id=row[0];if(!Number.isSafeInteger(id)||id<1)throw Error("Invalid MathOverflow ID");add("mo",String(id))}
 for(const row of extra.rows){
  const source=extra.sources[row[2]],ref=row[5];if(typeof source!=="string"||typeof ref!=="string")throw Error("Invalid research source");
  if(!/^(OEIS conjectures|arXiv abstracts|MathOverflow)/.test(source))continue;
  const u=new URL(ref);
  if(source.startsWith("OEIS conjectures")){
   const id=u.pathname.match(/^\/(A\d{6})\/?$/)?.[1];if(u.hostname!=="oeis.org"||!id)throw Error("Invalid OEIS identifier");add("oeis",id);
  }else if(source.startsWith("arXiv abstracts")){
   const id=u.pathname.replace(/^\/abs\//,"").replace(/v\d+$/,"");if(u.hostname!=="arxiv.org"||!arxiv.test(id))throw Error("Invalid arXiv identifier");add("arxiv",id);
  }else{
   const id=u.pathname.match(/^\/(?:questions|q)\/(\d+)(?:\/|$)/)?.[1];if(u.hostname!=="mathoverflow.net"||!id)throw Error("Invalid MathOverflow reference");add("mo",id);
  }
 }
 return {schema:1,format:"research-links-v1",revision,source:origin,inputs,counts,total:rows.size,rows:[...rows.values()].sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1])),note:"Factual identifiers discovered through public source snapshots; original sites linked. No statements, abstracts or proof claims. Candidate status is unreviewed."};
}
if(process.argv.includes("--self-test")){
 const d=extract({sources:["OEIS conjectures (not formalized)","arXiv abstracts (not formalized)","MathOverflow (not formalized)"],rows:[["","",0,[],"do not copy","https://oeis.org/A000001"],["","",1,[],"do not copy","https://arxiv.org/abs/2501.12345v2"],["","",2,[],"do not copy","https://mathoverflow.net/questions/1/test"]]}, {rows:[[1],[2]]});
 assert.deepEqual(d.counts,{mo:2,oeis:1,arxiv:1});assert.equal(d.total,4);assert.ok(!JSON.stringify(d).includes("do not copy"));console.log("Research identifier extraction self-test passed");process.exit(0);
}
const temp=await mkdtemp(join(tmpdir(),"rh-research-"));
try{
 const data=[];
 for(const f of inputs){
  const file=join(temp,f.name);
  const p=spawnSync("curl",["--fail","--location","--silent","--show-error","--retry","3","--max-time","240","--max-filesize","40000000","https://raw.githubusercontent.com/lefttosolve2/open-math-agents/"+revision+"/data/"+f.name,"-o",file],{stdio:"inherit"});
  if(p.status!==0)throw Error("Download failed "+f.name);
  const bytes=await readFile(file);if(sha(bytes)!==f.blob)throw Error("Pinned blob mismatch "+f.name);
  data.push(JSON.parse((f.name.endsWith(".gz")?gunzipSync(bytes,{maxOutputLength:150000000}):bytes).toString("utf8")));
 }
 const d=extract(...data);
 if(d.counts.mo<30000||d.counts.oeis<15000||d.counts.arxiv<2500)throw Error("Unexpected source coverage "+JSON.stringify(d.counts));
 const path=resolve("cloudflare-rh/public/open-math-research-links.json"),tmp=path+".tmp";
 await writeFile(tmp,JSON.stringify(d)+"\n");await rename(tmp,path);
 console.log("Research link snapshot:",JSON.stringify({counts:d.counts,total:d.total,revision}));
}finally{await rm(temp,{recursive:true,force:true})}
