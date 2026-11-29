import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {hash,validDigest,verifiedAsset} from './latex-asset-cache.mjs';
const root=await mkdtemp(join(tmpdir(),'rhmath-asset-test-'));
let downloads=0;
const body=Buffer.from('pinned runtime fixture'),digest=hash(body);
const download=async()=>{downloads++;return body};
try{
 assert.ok(validDigest(digest));assert.equal(validDigest('../bad'),false);
 await assert.rejects(verifiedAsset({digest:'../bad',cacheDir:root,download}),/Missing pinned/);
 await assert.rejects(verifiedAsset({digest,cacheDir:root,offline:true,download}),/Offline cache miss/);
 assert.deepEqual(await verifiedAsset({digest,cacheDir:root,download}),body);
 assert.equal(downloads,1);assert.deepEqual(await readFile(join(root,digest)),body);
 assert.deepEqual(await verifiedAsset({digest,cacheDir:root,offline:true,download}),body);assert.equal(downloads,1);
 await writeFile(join(root,digest),'corrupt');
 await assert.rejects(verifiedAsset({digest,cacheDir:root,offline:true,download}),/mismatch/);
 assert.equal(downloads,1);
 assert.deepEqual(await verifiedAsset({digest,cacheDir:root,download}),body);assert.equal(downloads,2);
 await assert.rejects(verifiedAsset({digest:hash(Buffer.from('other')),cacheDir:root,download}),/Downloaded asset SHA-256 mismatch/);
 assert.equal(downloads,3);
 console.log('Verified runtime cache: cold, warm, offline, corruption, digest mismatch all passed.');
}finally{await rm(root,{recursive:true,force:true})}
