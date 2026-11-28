// Download and validate entire pinned corpora, then persist the actual data in Git.
import {mkdtemp,readFile,writeFile,mkdir,rename,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {gzipSync,gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const lock=JSON.parse(await readFile(join(repo,"cloudflare-rh/scripts/formal-source-lock.json"),"utf8"));
const blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const formalDest=join(repo,"cloudflare-rh/vendor/formal-snapshot.json.gz");
const unsolvedDest=join(repo,"cloudflare-rh/public/open-math-unsolved-index.json");
const unsolvedRev="d371ee917ac9647fbb06cd6fc529deec6f3dda82";
const importer=join(repo,"cloudflare-rh/scripts/import-open-math-formal.mjs");
function run(command,args,env={}){
 const p=spawnSync(command,args,{cwd:repo,env:{...process.env,...env},stdio:"inherit"});
 if(p.error||p.status!==0)throw Error(command+" failed: "+(p.error?.message||p.status));
}
async function persist(path,bytes){
 await mkdir(dirname(path),{recursive:true});
 const temp=path+".tmp-"+process.pid;
 try{await writeFile(temp,bytes,{flag:"wx"});await rename(temp,path)}finally{await rm(temp,{force:true})}
}
function pack(lock,license,notice,records){
 if(records.length!==lock.count||new Set(records.map(x=>x.path)).size!==lock.count)throw Error("Incomplete bundle");
 const expected=new Map(lock.files.map(x=>[x.path,x]));
 for(const x of records){const b=Buffer.from(x.source,"utf8"),f=expected.get(x.path);if(!f||f.bytes!==b.length||blob(b)!==f.blob)throw Error("Invalid original "+x.path)}
 if(!license.includes("Apache License")||!license.includes("Version 2.0"))throw Error("Invalid license");
 return gzipSync(Buffer.from(JSON.stringify({schema:1,repository:lock.repository,revision:lock.revision,license,notice,records})),{level:9});
}
if(process.argv.includes("--self-test")){
 const b=Buffer.from("hello\n"),f={path:"FormalConjectures/A.lean",blob:blob(b),bytes:b.length};
 const l={repository:"test",revision:"test",count:1,files:[f]};
 const lic="Apache License Version 2.0";
 const p=pack(l,lic,"",[{path:f.path,source:b.toString()}]);
 assert.equal(JSON.parse(gunzipSync(p)).records[0].source,"hello\n");
 assert.throws(()=>pack(l,lic,"",[]));
 assert.throws(()=>pack(l,lic,"",[{path:f.path,source:"tamper"}]));
 console.log("Bulk bundle packing self-test passed");process.exit(0);
}
const args=new Set(process.argv.slice(2));
if([...args].some(a=>!["--formal-only","--unsolved-only","--push"].includes(a))||args.has("--formal-only")&&args.has("--unsolved-only"))throw Error("Usage: node scripts/sync-rh-corpus.mjs [--formal-only|--unsolved-only] [--push]");
if(args.has("--push")){const branch=spawnSync("git",["branch","--show-current"],{cwd:repo,encoding:"utf8"});if(branch.status!==0||branch.stdout.trim()!=="main")throw Error("--push requires local main branch");}
const temp=await mkdtemp(join(tmpdir(),"rh-corpus-"));
try{
 const paths=[];
 if(!args.has("--unsolved-only")){
  const checkout=join(temp,"upstream"),out=join(temp,"formal");
  run("git",["init",checkout]);
  run("git",["-C",checkout,"-c","core.autocrlf=false","fetch","--depth=1","https://github.com/"+lock.repository+".git",lock.revision]);
  run("git",["-C",checkout,"-c","core.autocrlf=false","checkout","--detach","FETCH_HEAD"]);
  await mkdir(out);
  run(process.execPath,[importer,out],{OM_FORMAL_SOURCE_ROOT:checkout});
  const manifest=JSON.parse(await readFile(join(out,"open-math-formal-manifest.json"),"utf8"));
  if(!manifest.complete||manifest.files.length!==lock.count)throw Error("Full formal import failed");
  const assets=join(out,"open-math-formal");
  const records=[];for(const f of lock.files)records.push({path:f.path,source:await readFile(join(assets,f.path),"utf8")});
  const license=await readFile(join(assets,"LICENSE.txt"),"utf8");
  let notice="";try{notice=await readFile(join(assets,"NOTICE.txt"),"utf8")}catch(e){if(e.code!=="ENOENT")throw e}
  const bytes=pack(lock,license,notice,records);
  await persist(formalDest,bytes);
  paths.push("cloudflare-rh/vendor/formal-snapshot.json.gz");
  // Independently read back the persisted archive with the ordinary build importer.
  const verify=join(temp,"verify");await mkdir(verify);
  run(process.execPath,[importer,verify],{OM_FORMAL_SOURCE_ROOT:"",OM_FORMAL_BUNDLE_PATH:formalDest});
  const checked=JSON.parse(await readFile(join(verify,"open-math-formal-manifest.json"),"utf8"));
  if(!checked.complete||checked.files.length!==lock.count)throw Error("Persisted bundle verification failed");
  console.log("Verified complete formal bundle:",checked.files.length,"files;",bytes.length,"compressed bytes");
 }
 if(!args.has("--formal-only")){
  const input=join(temp,"problems.json"),out=join(temp,"unsolved");await mkdir(out);
  run("curl",["--fail","--location","--silent","--show-error","--retry","3","--max-time","600","--max-filesize","125829120","https://huggingface.co/datasets/ulamai/UnsolvedMath/resolve/"+unsolvedRev+"/problems.json","-o",input]);
  if((await stat(input)).size>125829120)throw Error("Oversized input");
  run(process.execPath,[join(repo,"cloudflare-rh/scripts/import-open-math-unsolved.mjs"),out],{OM_UNSOLVED_SOURCE_JSON:input});
  const data=await readFile(join(out,"open-math-unsolved-index.json"));
  const d=JSON.parse(data);if(d.published!==17614||d.archived!==1417||d.rows.length+d.aliases.length!==17614)throw Error("UnsolvedMath count mismatch");
  await persist(unsolvedDest,data);
  await persist(join(dirname(unsolvedDest),"open-math-unsolved-attribution.txt"),await readFile(join(out,"open-math-unsolved-attribution.txt")));
  paths.push("cloudflare-rh/public/open-math-unsolved-index.json","cloudflare-rh/public/open-math-unsolved-attribution.txt");
 }
 // Do not commit or push when the complete build fails.
 run(process.execPath,[join(repo,"scripts/build-rh.mjs")],{OM_FORMAL_SOURCE_ROOT:"",OM_FORMAL_BUNDLE_PATH:formalDest,OM_UNSOLVED_SOURCE_JSON:""});
 if(args.has("--push")){
  run("git",["add","--",...paths]);
  const check=spawnSync("git",["diff","--cached","--quiet","--",...paths],{cwd:repo});
  if(check.status===1){run("git",["commit","-m","全量固化数学数据集并通过构建质检","--",...paths]);run("git",["push","origin","HEAD:main"])}
  else if(check.status!==0)throw Error("Git diff failed");
 }
 console.log("Bulk corpus workflow finished; production deployment is a separate verification step.");
}finally{await rm(temp,{recursive:true,force:true})}
