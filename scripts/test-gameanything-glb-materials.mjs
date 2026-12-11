import assert from 'node:assert/strict';
import {parseStaticGLB,validateStaticAsset,staticAssetProjection} from '../cloudflare-rh/public/gameanything-glb.mjs';
import {validateSceneModels,sceneModelVertices} from '../cloudflare-rh/public/gameanything-scene-models.mjs';
import {validatePlayerModel,playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
import {createAsset,exportAsset,importAsset} from '../cloudflare-rh/public/gameanything-asset-library.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
function fixture(type=5126,components=3,edit=()=>{},values=[1,0,0,0,1,0,0,0,1],normal=[0,0,1,0,0,1,0,0,1]){
 const bytes=type===5126?4:type===5123?2:1,stride=Math.ceil(components*bytes/4)*4,bin=72+3*stride;
 const j={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},material:0}]}],buffers:[{byteLength:bin}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36},{buffer:0,byteOffset:72,byteLength:3*stride,byteStride:stride}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC3'},{bufferView:2,componentType:type,count:3,type:'VEC'+components,...(type!==5126?{normalized:true}:{})}],materials:[{pbrMetallicRoughness:{baseColorFactor:[.5,.75,1,1],metallicFactor:0,roughnessFactor:1}}]};
 edit(j);let json=JSON.stringify(j);json+=' '.repeat((4-json.length%4)%4);const jb=new TextEncoder().encode(json),buf=new ArrayBuffer(28+jb.length+bin),d=new DataView(buf),u=(o,x)=>d.setUint32(o,x,true);
 u(0,0x46546c67);u(4,2);u(8,buf.byteLength);u(12,jb.length);u(16,0x4e4f534a);new Uint8Array(buf,20,jb.length).set(jb);u(20+jb.length,bin);u(24+jb.length,0x004e4942);
 const start=28+jb.length;
 [0,0,0,1,0,0,0,1,0].forEach((v,i)=>d.setFloat32(start+i*4,v,true));normal.forEach((v,i)=>d.setFloat32(start+36+i*4,v,true));
 for(let i=0;i<3;i++)for(let k=0;k<components;k++){const at=start+72+i*stride+k*bytes,v=values[i*components+k];if(type===5126)d.setFloat32(at,v,true);else if(type===5123)d.setUint16(at,v*65535,true);else d.setUint8(at,v*255)}
 return buf;
}
const rgb=[1,0,0,0,1,0,0,0,1],normals=[0,0,1,0,0,1,0,0,1],baseColor=[.5,.75,1];
for(const type of [5126,5121,5123])for(const components of [3,4]){
 const values=components===3?rgb:[1,0,0,1,0,1,0,1,0,0,1,1],asset=parseStaticGLB(fixture(type,components,()=>{},values));
 eq(asset.colors,rgb);eq(asset.normals,normals);eq(asset.baseColor,baseColor);eq(validateStaticAsset(asset),asset);
}
for(const edit of [j=>j.materials[0].alphaMode='BLEND',j=>j.materials[0].pbrMetallicRoughness.baseColorTexture={index:0},j=>j.materials[0].pbrMetallicRoughness.baseColorFactor=[1,1,1,.5],j=>j.materials[0].pbrMetallicRoughness.roughnessFactor=2,j=>j.materials[0].pbrMetallicRoughness=null,j=>j.materials[0].doubleSided='yes',j=>j.meshes[0].primitives[0].material=1,j=>j.accessors[1].count=2,j=>j.accessors[2].count=2,j=>j.accessors[2].normalized=true,j=>j.bufferViews[2].byteStride=5,j=>j.images=[{uri:'https://example.com/a.png'}]])bad(()=>parseStaticGLB(fixture(5126,3,edit)));
bad(()=>parseStaticGLB(fixture(5121,3,j=>delete j.accessors[2].normalized)));bad(()=>parseStaticGLB(fixture(5126,4,()=>{},[1,0,0,.5,0,1,0,1,0,0,1,1])));bad(()=>parseStaticGLB(fixture(5126,3,()=>{},rgb,[0,0,0,0,0,1,0,0,1])));bad(()=>parseStaticGLB(fixture(5126,3,()=>{},[2,0,0,0,1,0,0,0,1])));
const asset=parseStaticGLB(fixture());
for(const change of [{normals:[0,0,1]},{colors:[1,0,0]},{baseColor:[1,2,1]},{colors:Array(9)},{normals:[0,0,0,0,0,1,0,0,1]},{positions:Array(9)}])bad(()=>validateStaticAsset({...asset,...change}));
eq(staticAssetProjection(asset,0,640,420)[0].color,[43,64,85]);
const model={mesh:asset,x:1,y:0,z:0,angle:90,scale:.6,color:'#ffffff'};
const world=validateVoxel({...sampleVoxel,models:[model],playerModel:{mesh:asset,angle:90,scale:.6,color:'#ffffff'}});
eq(validateVoxel(world),world);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));
eq(world.models[0].mesh.colors,rgb);eq(world.playerModel.mesh.normals,normals);
const state=createVoxelState(world),v=sceneModelVertices(world,state);
eq(v.length,27);eq(v.slice(6,9),[.5,0,0]);eq(v.slice(15,18),[0,.75,0]);eq(v.slice(24,27),[0,0,1]);
for(let i=0;i<v.length;i+=9){ok(Math.abs(v[i+3]-1)<1e-8);ok(Math.abs(v[i+4])<1e-8);ok(Math.abs(v[i+5])<1e-8)}
eq(playerModelVertices(world.playerModel,state).slice(6,9),[.5,0,0]);
const a=createAsset('color','材质模型','mesh',asset,1);eq(importAsset(exportAsset(a),'copy').versions[0].data,asset);
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('"baseColor":[0.5,0.75,1]'));ok(html.includes('"normals"'));const code=html.match(/<script>([\s\S]*)<\/script>/)[1];const api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {sceneModelVertices,playerModelVertices}')();eq(api.sceneModelVertices(world,state),v);eq(api.playerModelVertices(world.playerModel,state),playerModelVertices(world.playerModel,state))}
console.log('GameAnything GLB 基础材质：'+n+'项断言通过');
