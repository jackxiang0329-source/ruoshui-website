import assert from 'node:assert/strict';
import {validateTexture,textureBytes,pixelsToTexture,pngTextureDimensions} from '../cloudflare-rh/public/gameanything-texture.mjs';
import {validateVoxelMaterials,voxelPatternUniforms} from '../cloudflare-rh/public/gameanything-materials.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const hex='a1b2c3'.repeat(1024),bytes=textureBytes(hex);
eq(validateTexture(hex.toUpperCase()),hex);eq(bytes.length,3072);eq(Array.from(bytes.slice(0,3)),[161,178,195]);
const rgba=new Uint8ClampedArray(4096);for(let i=0;i<rgba.length;i+=4)rgba.set([161,178,195,255],i);eq(pixelsToTexture(rgba),hex);
for(const v of [null,'',hex+'00','z'+hex.slice(1),'data:image/png;base64,'+hex,hex.slice(2)])bad(()=>validateTexture(v));
bad(()=>pixelsToTexture(new Uint8ClampedArray(4)));bad(()=>validateVoxelMaterials({pattern:'image'}));
const world=validateVoxel({...sampleVoxel,materials:{pattern:'image',texture:hex}});eq(world.materials.texture,hex);eq(voxelPatternUniforms(world.materials),{pattern:4,scale:4});eq(paintVoxel(world,1,0,0,'C').materials.texture,hex);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));
function header(w,h){const a=new Uint8Array(33);a.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const d=new DataView(a.buffer);d.setUint32(16,w);d.setUint32(20,h);return a}
eq(pngTextureDimensions(header(512,256)),{width:512,height:256});
for(const [w,h] of [[0,32],[4097,1],[4096,4096],[1,0]])bad(()=>pngTextureDimensions(header(w,h)));
bad(()=>pngTextureDimensions(new Uint8Array(33)));bad(()=>pngTextureDimensions(header(32,32).slice(0,24)));
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes(hex));ok(html.includes('function textureBytes'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 本地贴图：'+n+'项断言通过');
