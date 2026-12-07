import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const pins=JSON.parse(await readFile(new URL('./versions.json',import.meta.url),'utf8'));
// Independent compatibility expectations; changing an inventory requires explicit review.
const names=["busytex_worker.js","busytex_pipeline.js","busytex.js","busytex.wasm","texlive-basic.js","texlive-basic.data","texlive-recommended.js","texlive-recommended.data","texlive-extra.js","texlive-extra.data","biber.js","biber.wasm","biber.data"];
assert.deepEqual(pins.busytex.runtimeAssets,names);
const docker=await readFile(new URL('./Dockerfile',import.meta.url),'utf8');
assert.ok(docker.includes(pins.busytex.url)&&docker.includes(pins.busytex.sha256)&&docker.includes(pins.primary.commit));
const root=await mkdtemp(join(tmpdir(),'rhmath-runtime-identity-'));
const src=join(root,'src'),dist=join(root,'dist'),config=join(root,'versions.json'),report=join(dist,'rhmath-runtime-provenance.json');
const wasm=Buffer.from([0,97,115,109,1,0,0,0]);
const script=fileURLToPath(new URL('./runtime-provenance.mjs',import.meta.url));
const run=()=>spawnSync(process.execPath,[script,src,dist,config],{encoding:'utf8'});
const fails=pattern=>{const r=run();assert.notEqual(r.status,0);assert.match(r.stderr,pattern)};
try{
 await mkdir(src);await mkdir(dist);await writeFile(config,JSON.stringify(pins));
 for(const name of names){const data=name.endsWith('.wasm')?wasm:Buffer.from('fixture '+name);await writeFile(join(src,name),data);await writeFile(join(dist,name),data)}
 const ok=run();assert.equal(ok.status,0,ok.stderr);
 const proof=JSON.parse(await readFile(report,'utf8'));assert.equal(proof.upstreamArchiveSha256,pins.busytex.sha256);assert.deepEqual(Object.keys(proof.assets),names);
 for(const n of names){const data=await readFile(join(dist,n));assert.deepEqual(proof.assets[n],{bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')})}
 fails(/EEXIST/);await rm(report);
 const name='busytex.js',original=await readFile(join(src,name));await writeFile(join(dist,name),Buffer.alloc(original.length,65));fails(/differs from verified extraction/);await writeFile(join(dist,name),original);
 await writeFile(join(dist,'busytex.wasm'),Buffer.alloc(8));fails(/Invalid WASM header/);await writeFile(join(dist,'busytex.wasm'),wasm);
 await rm(join(dist,name));fails(/ENOENT/);await symlink(join(src,name),join(dist,name));fails(/Invalid asset file/);await rm(join(dist,name));await writeFile(join(dist,name),original);
 await writeFile(config,JSON.stringify({...pins,busytex:{...pins.busytex,runtimeAssets:[names[0],...names.slice(0,-1)]}}));fails(/Invalid pinned BusyTeX/);
 await assert.rejects(readFile(report),/ENOENT/);
 console.log('Runtime inventory, exact digests, tamper, WASM, missing file, symlink, duplicate and overwrite gates passed.');
}finally{await rm(root,{recursive:true,force:true})}
