// Publish the already built RHMath Pages assets without inheriting another site's Wrangler config.
import {spawnSync} from "node:child_process";
import {access,cp,mkdtemp,readFile,rm,writeFile,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {parseArgs} from "node:util";
import assert from "node:assert/strict";
const {values:v}=parseArgs({options:{revision:{type:"string"},"self-test":{type:"boolean",default:false}}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,sha=/^[a-f0-9]{40}$/;
async function exists(p){try{await access(p);return true}catch(e){if(e.code==="ENOENT")return false;throw e}}
async function noWranglerConfig(dir){
 for(let p=resolve(dir);;p=dirname(p)){
  for(const n of ["wrangler.toml","wrangler.json","wrangler.jsonc",".wrangler/deploy/config.json"]){
   if(await exists(join(p,n)))throw Error("Unexpected Wrangler configuration in isolated deployment directory or ancestor: "+n);
  }
  if(dirname(p)===p)break;
 }
}
async function withStage(source,action){
 const stage=await mkdtemp(join(tmpdir(),"rhmath-pages-"));
 try{
  await noWranglerConfig(stage);
  await cp(source,join(stage,"dist-rh"),{recursive:true});
  for(const n of ["wrangler.toml","wrangler.json","wrangler.jsonc",".wrangler/deploy/config.json"])assert.ok(!await exists(join(stage,"dist-rh",n)),"Unexpected configuration in public assets");
  return await action(stage);
 }finally{await rm(stage,{recursive:true,force:true})}
}
function checkProject(p,id){
 assert.ok(p?.name==="rhmath"&&p.production_branch==="main"&&p.subdomain==="rhmath.pages.dev","Wrong Pages production project");
 const bindings=p.deployment_configs?.production?.d1_databases||{};
 assert.ok(bindings&&typeof bindings==="object"&&!Array.isArray(bindings),"Malformed D1 configuration");
 if(Object.hasOwn(bindings,"DB")&&bindings.DB?.id!==id)throw Error("Production DB already points to a different database; refusing to overwrite");
 return bindings;
}
if(v["self-test"]){
 const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",p={name:"rhmath",production_branch:"main",subdomain:"rhmath.pages.dev",deployment_configs:{production:{d1_databases:{DB:{id}}}}};
 assert.equal(checkProject(p,id).DB.id,id);assert.throws(()=>checkProject(p,"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"));assert.throws(()=>checkProject({...p,name:"ruoshui-chat"},id));
 const fixture=await mkdtemp(join(tmpdir(),"rhmath-fixture-"));
 try{
  await writeFile(join(fixture,"wrangler.toml"),'name = "ruoshui-chat"\n');
  await mkdir(join(fixture,"dist-rh"));await writeFile(join(fixture,"dist-rh","_worker.js"),"fixture");
  await assert.rejects(noWranglerConfig(fixture),/Unexpected Wrangler/);
  let isolated;await withStage(join(fixture,"dist-rh"),async stage=>{isolated=stage;assert.equal(await readFile(join(stage,"dist-rh","_worker.js"),"utf8"),"fixture");assert.ok(!await exists(join(stage,"wrangler.toml")))});
  assert.ok(!await exists(isolated));
 }finally{await rm(fixture,{recursive:true,force:true})}
 console.log("RHMath isolated Pages staging and exact-project checks passed");process.exit(0);
}
const env=process.env,token=(env.CLOUDFLARE_API_TOKEN||"").trim(),account=env.CLOUDFLARE_ACCOUNT_ID,id=env.RHMATH_D1_DATABASE_ID,revision=v.revision;
assert.ok(token.length>=16&&/^[0-9a-f]{32}$/i.test(account||"")&&uuid.test(id||"")&&sha.test(revision||""),"Missing token, account, D1 ID or exact build revision");
const source=resolve("dist-rh"),built=JSON.parse(await readFile(join(source,"open-math-release.json"),"utf8"));
assert.equal(built.revision,revision,"Built revision mismatch; refusing to publish");assert.equal(built.openMathSchema,"0009");await access(join(source,"_worker.js"));await access(join(source,"_routes.json"));
const endpoint="/accounts/"+account+"/pages/projects/rhmath";
async function cf(path,body){
 const r=await fetch("https://api.cloudflare.com/client/v4"+path,{method:body?"PATCH":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(20000)});
 const d=await r.json().catch(()=>null);if(!r.ok||d?.success!==true)throw Error("Cloudflare API "+r.status+" at "+path+" (codes "+(d?.errors||[]).map(e=>e.code).join(",")+")");return d.result;
}
const db=await cf("/accounts/"+account+"/d1/database/"+id);assert.equal(db.uuid,id,"D1 database mismatch");
const before=await cf(endpoint),bindings=checkProject(before,id);
if(!bindings.DB){await cf(endpoint,{deployment_configs:{production:{d1_databases:{...bindings,DB:{id}}}}});}
assert.equal(checkProject(await cf(endpoint),id).DB?.id,id,"Production DB binding was not saved");
console.log("Verified rhmath production DB. Uploading from isolated directory, without the repository's Wrangler configuration.");
await withStage(source,async stage=>{
 const args=["--yes","wrangler@4.169.0","pages","deploy","dist-rh","--project-name","rhmath","--branch","main","--commit-hash",revision];
 const opts={cwd:stage,env:{...env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account},stdio:["ignore","inherit","inherit"]};
 const r=process.platform==="win32"?spawnSync("cmd.exe",["/d","/s","/c","npx "+args.join(" ")],opts):spawnSync("npx",args,opts);
 if(r.error)throw r.error;if(r.status!==0)throw Error("Isolated Pages upload failed: "+r.status);
});
assert.equal(checkProject(await cf(endpoint),id).DB?.id,id,"Production project lost its D1 binding during deployment");
const cleanEnv={...env};delete cleanEnv.CLOUDFLARE_API_TOKEN;
let passed=false;
for(let attempt=1;attempt<=3;attempt++){
 const r=spawnSync(process.execPath,["scripts/check-rhmath-production.mjs","--revision",revision],{env:cleanEnv,stdio:"inherit"});
 if(r.status===0){passed=true;break}
 if(attempt<3)await new Promise(r=>setTimeout(r,10000));
}
if(!passed)throw Error("Pages uploaded, but production acceptance failed. Do not treat as fully deployed.");
console.log("RHMath production read-only acceptance passed (13 checks). Agent and real Lean require separate verification.");
