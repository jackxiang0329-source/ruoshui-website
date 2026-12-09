import assert from 'node:assert/strict';
import {mkdtemp,copyFile,readFile,writeFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {validateConfig} from './deploy/cobalt/check-config.mjs';
const valid='COBALT_IMAGE=ghcr.io/imputnet/cobalt@sha256:'+'a'.repeat(64)+'\nCOBALT_API_URL=https://media.example.org/\n';
assert.equal(validateConfig(valid),true);
for(const bad of [valid.replace('@sha256:'+ 'a'.repeat(64),':latest'),valid.replace('media.example.org','127.0.0.1'),valid.replace('media.example.org','api.cobalt.tools'),valid.replace('https:','http:'),valid+'COBALT_API_URL=https://other.org/\n',valid+'TOKEN=secret\n'])assert.throws(()=>validateConfig(bad));
const temp=await mkdtemp(join(tmpdir(),'rhmath-cobalt-test-'));
try{
 const entry=join(temp,'init-keys.mjs'),keys=join(temp,'keys.json'),secrets=join(temp,'rhmath-media-secrets.local');
 await copyFile(new URL('./deploy/cobalt/init-keys.mjs',import.meta.url),entry);
 const run=()=>spawnSync(process.execPath,[entry],{encoding:'utf8'});
 await writeFile(secrets,'existing');
 assert.equal(run().status,1);assert.equal(await readFile(secrets,'utf8'),'existing');
 await assert.rejects(stat(keys),/ENOENT/);
 await rm(secrets);
 const result=run();assert.equal(result.status,0);
 const data=JSON.parse(await readFile(keys,'utf8')),secret=await readFile(secrets,'utf8'),key=Object.keys(data)[0];
 assert.match(key,/^[a-f0-9-]{36}$/);assert.ok(secret.includes('COBALT_API_KEY='+key));
 assert.ok(!result.stdout.includes(key)&&!result.stderr.includes(key));
 if(process.platform!=='win32'){assert.equal((await stat(keys)).mode&0o777,0o600);assert.equal((await stat(secrets)).mode&0o777,0o600)}
 assert.equal(run().status,1);assert.equal(await readFile(secrets,'utf8'),secret);
}finally{await rm(temp,{recursive:true,force:true})}
console.log('独立媒体配置、密钥不泄露、不覆盖及失败回滚测试通过（临时夹具，非生产密钥）');
