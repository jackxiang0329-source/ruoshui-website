import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MEDIA_FILES,MEDIA_RELEASE,mediaPins} from '../cloudflare-rh/src/media-asset-route.mjs';
import {preparePlan,verifyReadback} from './prepare-rhmath-media-r2.mjs';
const dir=await mkdtemp(join(tmpdir(),'rhmath-media-plan-'));
try{
 await mkdir(join(dir,'wrapper'));await mkdir(join(dir,'core'));
 for(const name of MEDIA_FILES)await writeFile(join(dir,name),'fixture');
 const manifest=join(dir,'manifest.json');await writeFile(manifest,JSON.stringify({enabled:true,wrapper:'0.12.15',core:'0.12.10',wasmBytes:7}));
 const plan=await preparePlan(dir);assert.equal(plan.objects.length,9);assert.ok(mediaPins(plan.pins));assert.equal(plan.objects[0].metadata.release,MEDIA_RELEASE);assert.equal(await verifyReadback(dir,plan.pins),9);
 await writeFile(join(dir,'wrapper/index.js'),'altered');await assert.rejects(verifyReadback(dir,plan.pins),/字节读回不一致/);
 await writeFile(join(dir,'wrapper/index.js'),'fixture');await writeFile(manifest,JSON.stringify({enabled:true,wrapper:'bad',core:'0.12.10',wasmBytes:7}));await assert.rejects(preparePlan(dir),/固定版本/);
 await rm(join(dir,'wrapper/index.js'));await assert.rejects(verifyReadback(dir,plan.pins));
 console.log('媒体 R2 计划：固定版本、9 项 SHA-256、实际读回及篡改/缺失拒绝通过（合成资源）');
}finally{await rm(dir,{recursive:true,force:true})}
