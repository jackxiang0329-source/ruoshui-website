import assert from 'node:assert/strict';
import {parseStaticGLB,importTexturedGLB,validateStaticAsset,modelVertexTexture,staticAssetProjection} from '../cloudflare-rh/public/gameanything-glb.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {sceneModelVertices} from '../cloudflare-rh/public/gameanything-scene-models.mjs';
import {playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
import {createAsset,exportAsset,importAsset} from '../cloudflare-rh/public/gameanything-asset-library.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++},reject=async f=>{await assert.rejects(f);n++};
// PNG signature/IHDR fixture only; decoder is deliberately mocked.
function fixture(type=5126,edit=()=>{},uv=[0,0,1,0,0,1],image=true){
 const bytes=type===5126?4:type===5123?2:1,stride=Math.ceil(bytes*2/4)*4,off=36+stride*3,bin=off+(image?36:0);
 const j={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},...(image?{material:0}:{})}]}],buffers:[{byteLength:bin}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:stride*3,byteStride:stride}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:type,count:3,type:'VEC2',...(type!==5126?{normalized:true}:{})}]};
 if(image){j.bufferViews.push({buffer:0,byteOffset:off,byteLength:33});j.materials=[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}];j.images=[{bufferView:2,mimeType:'image/png'}];j.textures=[{source:0}]}
 edit(j);let json=JSON.stringify(j);json+=' '.repeat((4-json.length%4)%4);const jb=new TextEncoder().encode(json),buf=new ArrayBuffer(28+jb.length+bin),d=new DataView(buf),u=(o,x)=>d.setUint32(o,x,true);
 u(0,0x46546c67);u(4,2);u(8,buf.byteLength);u(12,jb.length);u(16,0x4e4f534a);new Uint8Array(buf,20,jb.length).set(jb);u(20+jb.length,bin);u(24+jb.length,0x004e4942);
 const start=28+jb.length;[0,0,0,1,0,0,0,1,0].forEach((v,i)=>d.setFloat32(start+i*4,v,true));
 for(let i=0;i<3;i++)for(let k=0;k<2;k++){const at=start+36+i*stride+k*bytes,v=uv[i*2+k];if(type===5126)d.setFloat32(at,v,true);else if(type===5123)d.setUint16(at,v*65535,true);else d.setUint8(at,v*255)}
 if(image){const p=new Uint8Array(buf,start+off,33);p.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const dv=new DataView(buf,start+off,33);dv.setUint32(16,32);dv.setUint32(20,32)}
 return buf;
}
const pixels=Array(1024).fill('ffffff');pixels[0]='ff0000';pixels[31]='00ff00';pixels[31*32]='0000ff';const hex=pixels.join('');
let decodes=0;const decode=async p=>{decodes++;eq(p.length,33);eq(p[0],137);return hex};
for(const type of [5126,5121,5123]){
 const a=await importTexturedGLB(fixture(type),decode);eq(a.uv,[0,0,1,0,0,1]);eq(a.texture,hex);eq(modelVertexTexture(a,0),[1,0,0]);eq(modelVertexTexture(a,1),[0,1,0]);eq(modelVertexTexture(a,2),[0,0,1]);eq(validateStaticAsset(a),a);
 const plain=parseStaticGLB(fixture(type,()=>{},undefined,false));eq(plain.uv,a.uv);ok(!plain.texture);
}
eq(decodes,3);bad(()=>parseStaticGLB(fixture()));
for(const edit of [j=>j.images[0].uri='https://example.com/x.png',j=>j.images[0].mimeType='image/jpeg',j=>j.images[0].bufferView=9,j=>j.images[0].bufferView=1,j=>j.textures[0].source=1,j=>j.materials[0].pbrMetallicRoughness.baseColorTexture.texCoord=1,j=>delete j.meshes[0].primitives[0].attributes.TEXCOORD_0,j=>j.accessors[1].count=2,j=>j.bufferViews[2].byteStride=4,j=>j.samplers=[{}],j=>j.extensionsUsed=['KHR_texture_transform']])await reject(()=>importTexturedGLB(fixture(5126,edit),decode));
await reject(()=>importTexturedGLB(fixture(5126,()=>{},[0,0,2,0,0,1]),decode));await reject(()=>importTexturedGLB(fixture(5121,j=>delete j.accessors[1].normalized),decode));eq(decodes,3);
const a=await importTexturedGLB(fixture(),decode);
await reject(()=>importTexturedGLB(fixture(),async()=>{throw Error('decode failed')}));await reject(()=>importTexturedGLB(fixture(),async()=> 'bad'));
for(const change of [{uv:undefined},{uv:[0,0]},{uv:[0,0,1,0,0,2]},{texture:'bad'}])bad(()=>validateStaticAsset({...a,...change}));
eq(staticAssetProjection(a,0,640,420)[0].color,[85,85,85]);
const model={mesh:a,x:1,y:0,z:0,angle:0,scale:.6,color:'#ffffff'},world=validateVoxel({...sampleVoxel,models:[model],playerModel:{mesh:a,angle:0,scale:.6,color:'#ffffff'}});
eq(validateVoxel(world),world);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));const state=createVoxelState(world),v=sceneModelVertices(world,state);
eq(v.slice(6,9),[1,0,0]);eq(v.slice(15,18),[0,1,0]);eq(v.slice(24,27),[0,0,1]);eq(playerModelVertices(world.playerModel,state).slice(6,9),[1,0,0]);
const asset=createAsset('uv','贴图模型','mesh',a,1);eq(importAsset(exportAsset(asset),'copy').versions[0].data,a);
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes(hex));ok(html.includes('function modelVertexTexture'));const code=html.match(/<script>([\s\S]*)<\/script>/)[1],api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {sceneModelVertices,playerModelVertices}')();eq(api.sceneModelVertices(world,state),v);eq(api.playerModelVertices(world.playerModel,state),playerModelVertices(world.playerModel,state))}
console.log('GameAnything GLB UV及内嵌贴图：'+n+'项断言通过');
