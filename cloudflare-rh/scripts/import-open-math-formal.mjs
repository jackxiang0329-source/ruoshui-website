// Vendor original Lean source files; do not execute source or claim a proof.
import {readFile,writeFile,mkdir,lstat,rm} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {scanDeclarations,declarationCounts,testDeclarationScanner} from "./formal-declarations.mjs";
const revision="f606af160664c5a10952e9a957b100a1cd45bbeb",repository="google-deepmind/formal-conjectures";
const goodPath=p=>/^FormalConjectures(?:ForMathlib)?\/[A-Za-z0-9_./-]+\.lean$/.test(p)&&!p.split("/").some(x=>!x||x==="."||x==="..");
const sha=s=>createHash("sha256").update(s).digest("hex");
const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
const lock=JSON.parse(await readFile(new URL("./formal-source-lock.json",import.meta.url),"utf8"));
if(lock.schema!==1||lock.repository!==repository||lock.revision!==revision||lock.license!=="Apache-2.0"||lock.count!==2168||!Array.isArray(lock.files)||lock.files.length!==lock.count)throw Error("Invalid pinned source lock");
const expected=new Map(lock.files.map(f=>[f.path,f]));
if(expected.size!==lock.count||lock.files.some(f=>!goodPath(f.path)||!/^[a-f0-9]{40}$/.test(f.blob)||!Number.isSafeInteger(f.bytes)||f.bytes<=0)||lock.files.reduce((n,f)=>n+f.bytes,0)!==lock.totalBytes)throw Error("Invalid source lock entries");
function verifyOriginal(path,bytes,blob){const f=expected.get(path);if(!f||f.bytes!==bytes.length||gitBlob(bytes)!==f.blob||(blob!==undefined&&blob!==f.blob))throw Error("Pinned source integrity failure: "+path);}
function describe(path,source){if(!goodPath(path)||!source.length||source.length>4*1024*1024)throw Error("Invalid source "+path);return {id:"source-formal-"+sha(path).slice(0,24),path,bytes:source.length,sha256:sha(source),declarations:path.startsWith("FormalConjectures/")?scanDeclarations(source.toString("utf8")):[]}}
function git(root,...args){const r=spawnSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:32*1024*1024});if(r.status!==0)throw Error("Git command failed: "+r.stderr);return r.stdout}
if(process.argv.includes("--self-test")){
 testDeclarationScanner();
 assert.ok(goodPath("FormalConjectures/ErdosProblems/91.lean"));assert.ok(!goodPath("FormalConjectures/../evil.lean"));assert.ok(!goodPath("FormalConjectures/./evil.lean"));assert.ok(!goodPath("FormalConjecturesUtil/Test.lean"));
 assert.equal(describe("FormalConjectures/A.lean",Buffer.from("theorem a : True := sorry")).sha256.length,64);
 assert.throws(()=>describe("FormalConjectures/A.lean",Buffer.alloc(0)));assert.throws(()=>verifyOriginal(lock.files[0].path,Buffer.from("tampered")));assert.equal(gitBlob(Buffer.from("hello\n")),"ce013625030ba8dba906f756967f9e9ca394464a");console.log("Formal import validation passed");process.exit(0);
}
const output=resolve(process.argv[2]||"dist-rh"),root=process.env.OM_FORMAL_SOURCE_ROOT?resolve(process.env.OM_FORMAL_SOURCE_ROOT):null;
const bundlePath=process.env.OM_FORMAL_BUNDLE_PATH||fileURLToPath(new URL("../vendor/formal-snapshot.json.gz",import.meta.url));
const seedFiles=["open-math-formal-seed.json",...["001-015","016-030","031-045","046-060","061-075","076-090","103-118","119-135","136-150","151-164","165-181","182-195","green-001-015","oeis-001-010","oeis-011-024","arxiv-001-011","arxiv-012-024"].map(x=>"open-math-formal-seed-"+x+".json")];
const seed={records:[]};
for(const name of seedFiles){const d=JSON.parse(await readFile(new URL("../public/"+name,import.meta.url),"utf8"));if(d.repository!==repository||d.revision!==revision||d.license!=="Apache-2.0"||!Array.isArray(d.records))throw Error("Unexpected seed provenance "+name);seed.records.push(...d.records)}
if(seed.records.length!==228||new Set(seed.records.map(x=>x.path)).size!==228)throw Error("Incomplete seed set");
for(const entry of seed.records){if(typeof entry.source!=="string"||typeof entry.blob!=="string")throw Error("Invalid seed record");verifyOriginal(entry.path,Buffer.from(entry.source,"utf8"),entry.blob)}
const assets=join(output,"open-math-formal");await rm(assets,{recursive:true,force:true});await mkdir(assets,{recursive:true});
const files=[],seen=new Set();async function add(path,source){const f=describe(path,source);if(seen.has(path))throw Error("Duplicate source "+path);seen.add(path);const dest=join(assets,path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,source);files.push(f)}
let complete=false;
if(root){
 if(git(root,"rev-parse","HEAD").trim()!==revision)throw Error("Formal source revision mismatch");
 const license=await readFile(join(root,"LICENSE"),"utf8");if(!license.includes("Apache License")||!license.includes("Version 2.0"))throw Error("Unexpected source license");
 const paths=git(root,"ls-files","-z","--","FormalConjectures","FormalConjecturesForMathlib").split("\0").filter(p=>p.endsWith(".lean"));
 if(paths.length!==lock.count||new Set(paths).size!==lock.count||paths.some(path=>!expected.has(path)))throw Error("Incomplete or unexpected pinned source checkout: "+paths.length);
 for(const path of paths){if(!goodPath(path))throw Error("Unsafe/unsupported Lean path: "+path);const file=join(root,path),st=await lstat(file);if(!st.isFile()||st.size>4*1024*1024)throw Error("Invalid source file "+path);const bytes=await readFile(file);verifyOriginal(path,bytes);await add(path,bytes)}
 for(const entry of seed.records){const match=files.find(f=>f.path===entry.path);if(!match||match.sha256!==sha(Buffer.from(entry.source,"utf8")))throw Error("Pinned source differs from verified seed: "+entry.path)}
 await writeFile(join(assets,"LICENSE.txt"),license);try{await writeFile(join(assets,"NOTICE.txt"),await readFile(join(root,"NOTICE")))}catch(e){if(e.code!=="ENOENT")throw e}complete=true;
}else{
 let compressed;try{compressed=await readFile(bundlePath)}catch(e){if(e.code!=="ENOENT")throw e}
 if(compressed){
  if(compressed.length>16*1024*1024)throw Error("Oversized compressed formal snapshot");
  const bundle=JSON.parse(gunzipSync(compressed,{maxOutputLength:64*1024*1024}).toString("utf8"));
  if(bundle.schema!==1||bundle.repository!==repository||bundle.revision!==revision||!Array.isArray(bundle.records)||bundle.records.length!==lock.count||typeof bundle.license!=="string"||!bundle.license.includes("Apache License")||!bundle.license.includes("Version 2.0"))throw Error("Invalid formal bundle");
  for(const record of bundle.records){if(typeof record.source!=="string")throw Error("Invalid bundle record");const bytes=Buffer.from(record.source,"utf8");verifyOriginal(record.path,bytes);await add(record.path,bytes)}
  if(seen.size!==lock.count||lock.files.some(f=>!seen.has(f.path)))throw Error("Incomplete formal bundle");
  await writeFile(join(assets,"LICENSE.txt"),bundle.license);if(typeof bundle.notice==="string"&&bundle.notice)await writeFile(join(assets,"NOTICE.txt"),bundle.notice);
  complete=true;
 }else{
 for(const entry of seed.records)await add(entry.path,Buffer.from(entry.source,"utf8"));
 await writeFile(join(assets,"LICENSE.txt"),await readFile(new URL("../public/open-math-source-license.txt",import.meta.url)));
 }
}
files.sort((a,b)=>a.path.localeCompare(b.path));
const declarationRows=files.flatMap(f=>f.declarations.map(d=>({id:"decl-"+sha(f.path+"\0"+d.line+"\0"+d.name).slice(0,24),path:f.path,sourceSha256:f.sha256,...d})));
if(new Set(declarationRows.map(d=>d.id)).size!==declarationRows.length)throw Error("Duplicate declaration locator");
const counts=declarationCounts(declarationRows);
await writeFile(join(output,"open-math-formal-declarations.json"),JSON.stringify({schema:1,repository,revision,license:"Apache-2.0",complete,method:"explicit-category lexical inventory; not Lean elaborated or independently reviewed",sourceFiles:files.length,counts,rows:declarationRows}));
await writeFile(join(output,"open-math-formal-manifest.json"),JSON.stringify({schema:1,repository,revision,license:"Apache-2.0",complete,expectedFiles:lock.count,expectedBytes:lock.totalBytes,declarationCounts:counts,files}));console.log(JSON.stringify({formalFiles:files.length,complete,revision,declarationCounts:counts,mode:complete?"pinned repository snapshot":"bundled seed only"}));
