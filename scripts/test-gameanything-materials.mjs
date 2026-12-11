import assert from 'node:assert/strict';
import {defaultVoxelMaterials,validateVoxelMaterials,voxelMaterialColors,voxelPatternUniforms} from '../cloudflare-rh/public/gameanything-materials.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {paintVoxel,voxelDraft} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
eq(validateVoxel(sampleVoxel),sampleVoxel);eq(validateVoxelMaterials({}),defaultVoxelMaterials());
const raw={floor:'#FF0000',wall:'#00ff00',pattern:'brick',scale:8},m=validateVoxelMaterials(raw);
eq(m.floor,'#ff0000');eq(voxelMaterialColors(m).floor,[1,0,0]);eq(voxelMaterialColors(m).wall,[0,1,0]);eq(voxelPatternUniforms(m),{pattern:2,scale:8});
for(const [i,pattern] of ['solid','checker','brick','stripes'].entries())eq(voxelPatternUniforms({pattern}),{pattern:i,scale:4});
for(const invalid of [null,[],{url:'https://example.com'},{shader:'void main(){}'},{floor:'red'},{floor:'#abc'},{wall:'#12345678'},{pattern:'unknown'},{scale:0},{scale:13},{scale:1.2},{scale:'4'},JSON.parse('{"__proto__":{}}')])bad(()=>validateVoxelMaterials(invalid));
const world=validateVoxel({...sampleVoxel,materials:raw});eq(world.materials,m);eq(voxelDraft(world).materials,m);eq(paintVoxel(world,1,0,0,'C').materials,m);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));ok(!Object.hasOwn(sampleVoxel,'materials'));
const state=createVoxelState(world),old=voxelMesh(sampleVoxel,state),mesh=voxelMesh(world,state);
eq(mesh.length,old.length);eq(Array.from(mesh.slice(6,9)),[1,0,0]);ok(Array.from(mesh.slice(-12*324)).every((v,i)=>v===old[old.length-12*324+i]));
for(let i=0;i<mesh.length;i+=9){eq(Array.from(mesh.slice(i,i+6)),Array.from(old.slice(i,i+6)));ok(mesh.slice(i+6,i+9).every(v=>v>=0&&v<=1))}
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('"pattern":"brick"'));ok(html.includes('function voxelPatternUniforms'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 材质：'+n+'项断言通过');
