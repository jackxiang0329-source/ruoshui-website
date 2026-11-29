// Token-only manual release; exact existing production project and database only.
import {spawnSync} from "node:child_process";
import {readFile,readdir} from "node:fs/promises";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:v}=parseArgs({options:{deploy:{type:"boolean",default:false},"self-test":{type:"boolean",default:false},revision:{type:"string"}}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,sha=/^[0-9a-f]{40}$/;
function checkProject(d,id){
 assert.ok(d.success===true&&d.result?.name==="rhmath"&&d.result.production_branch==="main"&&d.result.subdomain==="rhmath.pages.dev","Cloudflare production project mismatch");
 assert.ok(uuid.test(id||"")&&d.result.deployment_configs?.production?.d1_databases?.DB?.id===id,"Existing exact production DB binding required");
}
if(v["self-test"]){
 const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",d={success:true,result:{name:"rhmath",production_branch:"main",subdomain:"rhmath.pages.dev",deployment_configs:{production:{d1_databases:{DB:{id}}}}}};
 checkProject(d,id);assert.throws(()=>checkProject(d,"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"));assert.throws(()=>checkProject({...d,result:{...d.result,subdomain:"other.pages.dev"}},id));assert.throws(()=>checkProject({...d,result:{...d.result,deployment_configs:{}}},id));console.log("Production project and exact DB binding fixtures passed");process.exit(0)
}
assert.ok(Number(process.versions.node.split(".")[0])>=22,"Node.js 22 or later required");
const env=process.env,token=(env.CLOUDFLARE_API_TOKEN||"").trim();
let account=env.CLOUDFLARE_ACCOUNT_ID,id=env.RHMATH_D1_DATABASE_ID;
assert.ok(token.length>=16,"The deployment process did not receive a complete Cloudflare API token. Re-run DEPLOY-RHMATH.cmd and paste the token itself, not the curl command.");
assert.ok(!account||/^[a-f0-9]{32}$/i.test(account),"Invalid account ID");
assert.ok(!id||uuid.test(id),"Invalid database ID");
async function cf(path){const r=await fetch("https://api.cloudflare.com/client/v4"+path,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(20000)});if(!r.ok)throw Object.assign(Error("Cloudflare HTTP "+r.status+" at "+path.split("?")[0]),{status:r.status});const d=await r.json();if(d.success!==true)throw Error("Cloudflare returned an unsuccessful response");return d}
if(!account){
 const candidates=[];let page=1;
 for(;page<=10;page++){
  const d=await cf("/accounts?per_page=50&page="+page);assert.ok(Array.isArray(d.result),"Account list unavailable");
  for(const a of d.result){if(!/^[a-f0-9]{32}$/i.test(a.id||""))continue;try{const p=await cf("/accounts/"+a.id+"/pages/projects/rhmath");const binding=p.result?.deployment_configs?.production?.d1_databases?.DB?.id;checkProject(p,binding);if(!id||id===binding)candidates.push({account:a.id,id:binding})}catch(e){if(![403,404].includes(e.status))throw e}}
  if(d.result.length<50||page>=Number(d.result_info?.total_pages||Infinity))break;
 }
 assert.ok(page<=10,"Account list too large; supply account ID");
 assert.equal(candidates.length,1,"Cannot uniquely discover rhmath with existing production DB. Set account ID (Account Settings Read may be needed).");
 account=candidates[0].account;id=candidates[0].id;
}
if(!id){const p=await cf("/accounts/"+account+"/pages/projects/rhmath");id=p.result?.deployment_configs?.production?.d1_databases?.DB?.id;checkProject(p,id)}
env.CLOUDFLARE_ACCOUNT_ID=account;env.RHMATH_D1_DATABASE_ID=id;
console.log("Selected rhmath account and DB:",account,id);
const git=args=>spawnSync("git",args,{encoding:"utf8",stdio:["ignore","pipe","ignore"]});
const root=git(["rev-parse","--show-toplevel"]);const head=git(["rev-parse","HEAD"]);let revision;
if(head.status===0&&root.status===0&&root.stdout.trim().replaceAll("\\","/").toLowerCase()===process.cwd().replaceAll("\\","/").toLowerCase()){revision=head.stdout.trim();const clean=git(["status","--porcelain","--untracked-files=no"]);assert.equal(clean.status,0);assert.equal(clean.stdout.trim(),"","Tracked changes; refusing release");if(v.revision)assert.equal(v.revision,revision,"Revision mismatch")}
else{revision=v.revision||env.RHMATH_RELEASE_REVISION;assert.ok(sha.test(revision||""),"Source archive requires original 40-character commit revision");console.log("Archive revision is operator-supplied, not independently verified against Git.")}
assert.match(revision,sha);
async function project(){const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/pages/projects/rhmath",{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error("Cloudflare project lookup HTTP "+response.status);checkProject(await response.json(),id)}
await project();console.log("Exact production project and DB binding verified. Revision:",revision);
if(!v.deploy){console.log("Read-only preflight completed. No changes. Add --deploy to execute.");process.exit(0)}
if(!env.RHMATH_DEPLOY_CONFIRMED&&process.stdin.isTTY){const {createInterface}=await import("node:readline/promises");const rl=createInterface({input:process.stdin,output:process.stdout});const answer=await rl.question("Build, migrate and deploy this exact rhmath project? Type Y: ");rl.close();if(answer.trim().toUpperCase()!=="Y"){console.log("Cancelled: no writes.");process.exit(0)}}
const migrations=(await readdir("cloudflare-rh/migrations")).filter(x=>/^000[2-9]_open_math.*\.sql$/.test(x)).sort();assert.deepEqual(migrations.map(x=>x.slice(0,4)),["0002","0003","0004","0005","0006","0007","0008","0009"]);
const run=(cmd,args,childEnv=env)=>{const r=spawnSync(cmd,args,{env:childEnv,stdio:"inherit"});if(r.error)throw r.error;if(r.status!==0)throw Error("Command failed: "+cmd+" (exit "+r.status+")")};
const npm=args=>process.platform==="win32"?run("cmd.exe",["/d","/s","/c","npx --yes wrangler@4 "+args.join(" ")]):run("npx",["--yes","wrangler@4",...args]);
const cleanEnv={...env,GITHUB_SHA:revision};delete cleanEnv.CLOUDFLARE_API_TOKEN;
run(process.execPath,["scripts/build-rh.mjs"],cleanEnv);
const built=JSON.parse(await readFile("dist-rh/open-math-release.json","utf8"));assert.equal(built.revision,revision);assert.equal(built.openMathSchema,"0009");
await project();
for(const file of migrations){assert.match(file,/^[a-z0-9_]+\.sql$/);npm(["d1","execute",id,"--remote","--file","cloudflare-rh/migrations/"+file])}
npm(["pages","deploy","dist-rh","--project-name","rhmath","--branch","main","--commit-hash",revision]);
let passed=false;
for(let attempt=1;attempt<=3;attempt++){const r=spawnSync(process.execPath,["scripts/check-rhmath-production.mjs","--revision",revision],{stdio:"inherit",env:cleanEnv});if(r.status===0){passed=true;break}if(attempt<3)await new Promise(resolve=>setTimeout(resolve,10000))}
if(!passed)throw Error("Upload may have succeeded, but production acceptance FAILED. Review Cloudflare deployment and health.");
console.log("Production read-only acceptance passed. Real Agent and Lean end-to-end still require separate verification.");
