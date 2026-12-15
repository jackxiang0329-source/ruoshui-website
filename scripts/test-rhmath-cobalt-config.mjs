import assert from 'node:assert/strict';
import {mkdtemp,copyFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {validateConfig} from './deploy/cobalt/check-config.mjs';
const image='ghcr.io/imputnet/cobalt@sha256:'+'a'.repeat(64);
const config=(url='https://media.example.org/',img=image)=>`COBALT_IMAGE=${img}\nCOBALT_API_URL=${url}\n`;
const valid=config();
assert.equal(validateConfig(valid),true);
assert.equal(validateConfig('# fixture\r\n'+valid.replaceAll('\n','\r\n')),true);
const invalid=[config(undefined,'ghcr.io/imputnet/cobalt:latest'),config(undefined,'example.org/cobalt@sha256:'+'a'.repeat(64)),...['http://media.example.org/','https://127.0.0.1/','https://[::1]/','https://api.cobalt.tools/','https://media.local/','https://user:secret@media.example.org/','https://media.example.org:8443/','https://media.example.org/api','https://media.example.org/?x=1','https://media.example.org/#x'].map(url=>config(url)),valid+'COBALT_API_URL=https://other.org/\n',valid+'TOKEN=fixture-secret\n','COBALT_IMAGE='+image+'\n','x'.repeat(8193)];
for(const value of invalid)assert.throws(()=>validateConfig(value));
const dir=await mkdtemp(join(tmpdir(),'rhmath-config-test-'));
try{
 const entry=join(dir,'check-config.mjs');
 await copyFile(new URL('./deploy/cobalt/check-config.mjs',import.meta.url),entry);
 const run=()=>spawnSync(process.execPath,[entry],{encoding:'utf8'});
 assert.equal(run().status,1);
 await writeFile(join(dir,'.env'),valid);assert.equal(run().status,0);
 await writeFile(join(dir,'.env'),valid+'TOKEN=fixture-secret\n');
 const result=run();assert.equal(result.status,1);assert.ok(!(result.stdout+result.stderr).includes('fixture-secret'));
}finally{await rm(dir,{recursive:true,force:true})}
console.log('PASS: Cobalt config preflight; 2 valid cases, '+invalid.length+' rejected cases, 3 CLI exit checks and secret redaction (local fixtures only)');
