// Actual local Docker infrastructure failure; no image pull, production requests or secrets.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const sha=s=>createHash('sha256').update(s).digest('hex');
const image='sha256:'+'0'.repeat(64);
const ready=spawnSync('docker',['info','--format','{{.ServerVersion}}'],{encoding:'utf8',timeout:20000});
assert.equal(ready.status,0,'A real Docker daemon is required');
assert.ok(ready.stdout.trim());
const missing=spawnSync('docker',['image','inspect',image],{encoding:'utf8',timeout:20000});
assert.notEqual(missing.status,0,'Negative fixture image must be absent');
const tmp=await mkdtemp(join(tmpdir(),'rhmath-runner-negative-'));
try{
 const harness='import Mathlib\ntheorem om_target : True := by\n  __OM_TACTICS__\n#print axioms om_target\n';
 const job={submission_id:randomUUID(),content:'trivial',content_hash:sha('trivial'),statement_hash:sha('fixture only'),source_commit:'a'.repeat(40),harness_hash:sha(harness)};
 const jf=join(tmp,'job.json'),hf=join(tmp,'target.lean'),rf=join(tmp,'report.json');
 await writeFile(jf,JSON.stringify(job));await writeFile(hf,harness);
 const child=spawnSync(process.execPath,['cloudflare-rh/scripts/verify-open-math.mjs','--job',jf,'--harness',hf,'--image',image,'--operator','isolated CI fixture','--out',rf],{encoding:'utf8',timeout:120000,env:Object.fromEntries(['PATH','HOME','LANG','TMPDIR','DOCKER_HOST','DOCKER_CONTEXT','XDG_RUNTIME_DIR'].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]))});
 assert.equal(child.status,1,child.stderr);
 const report=JSON.parse(await readFile(rf,'utf8'));
 assert.equal(report.status,'runner_error');assert.equal(report.image_digest,image);
 assert.equal(report.content_hash,job.content_hash);assert.equal(report.harness_hash,job.harness_hash);
 assert.deepEqual(report.axioms,[]);assert.match(report.report,/no such image|unable to find image|not found/i);
 console.log('PASS actual Docker missing-image failure is runner_error, never mathematical retry evidence (no Lean execution)');
}finally{await rm(tmp,{recursive:true,force:true})}
