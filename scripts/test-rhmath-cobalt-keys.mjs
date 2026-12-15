import assert from 'node:assert/strict';
import {mkdtemp,copyFile,readFile,writeFile,stat,rm,lstat,symlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const script=new URL('../scripts/deploy/cobalt/init-keys.mjs',import.meta.url);
const root=await mkdtemp(join(tmpdir(),'rhmath-keys-test-'));
const file=join(root,'init-keys.mjs'),keys=join(root,'keys.json'),secrets=join(root,'rhmath-media-secrets.local');
const run=()=>spawnSync(process.execPath,[file],{encoding:'utf8'});
const absent=async path=>assert.rejects(lstat(path),{code:'ENOENT'});
try{
 await copyFile(script,file);
 const first=run();assert.equal(first.status,0);
 const k=await readFile(keys,'utf8'),s=await readFile(secrets,'utf8'),data=JSON.parse(k),key=Object.keys(data)[0];
 assert.match(key,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.deepEqual(data[key],{name:'RHMath',limit:10});
 assert.match(s,new RegExp('^COBALT_API_KEY='+key+'\\nRHMATH_MEDIA_ACCESS_TOKEN=[A-Za-z0-9_-]{43}\\n$'));
 assert.ok(!first.stdout.includes(key)&&!first.stdout.includes(s.split('=')[2].trim()));
 if(process.platform!=='win32')for(const p of [keys,secrets])assert.equal((await stat(p)).mode&0o777,0o600);
 assert.notEqual(run().status,0);assert.equal(await readFile(keys,'utf8'),k);assert.equal(await readFile(secrets,'utf8'),s);
 await rm(keys);assert.notEqual(run().status,0);await absent(keys);assert.equal(await readFile(secrets,'utf8'),s);
 await rm(secrets);await writeFile(keys,k);assert.notEqual(run().status,0);await absent(secrets);assert.equal(await readFile(keys,'utf8'),k);
 await rm(keys);if(process.platform!=='win32'){await symlink(join(root,'missing'),secrets);assert.notEqual(run().status,0);await absent(keys);assert.ok((await lstat(secrets)).isSymbolicLink());await rm(secrets)}
 assert.equal(run().status,0);
 console.log('Cobalt 密钥初始化：随机格式、配对、权限、不泄露、拒绝覆盖及单文件残留保护通过');
}finally{await rm(root,{recursive:true,force:true})}
