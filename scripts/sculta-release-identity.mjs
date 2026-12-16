import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Official release workflow 49248541434, job 151512495236, 2026-12-14.
// SHA-1 is the published tarball identity; SHA-512 verifies npm pack integrity.
export const SCULTA_RELEASE=Object.freeze({name:'sculta-3d',version:'0.4.7',gitHead:'72f85d57e766fcaab7cf7d23e638c77cd653566a',shasum:'fef76050691acdfe3a6f47f339324ac0bef665c5'});
export function verifyReleasePack(pack,bytes,release=SCULTA_RELEASE){
 assert.ok(pack&&pack.name===release.name&&pack.version===release.version,'Unexpected Sculta package identity');
 assert.equal(pack.filename,`${release.name}-${release.version}.tgz`);
 assert.ok(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=32*1024*1024,'Invalid Sculta tarball bytes');
 assert.match(release.gitHead,/^[a-f0-9]{40}$/);
 assert.match(release.shasum,/^[a-f0-9]{40}$/);
 const sha1=createHash('sha1').update(bytes).digest('hex');
 const integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
 assert.equal(pack.shasum,release.shasum,'npm tarball differs from official publish log');
 assert.equal(sha1,release.shasum,'Sculta tarball bytes differ from official publish log');
 assert.equal(pack.integrity,integrity,'Sculta tarball SHA-512 integrity mismatch');
 return {gitHead:release.gitHead,shasum:sha1,integrity};
}
