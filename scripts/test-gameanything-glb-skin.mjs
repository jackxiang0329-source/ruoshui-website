import assert from 'node:assert/strict';
import {parseStaticGLB,importTexturedGLB,importGLBSkinData} from '../cloudflare-rh/public/gameanything-glb.mjs';
import {importSkinnedGLB} from '../cloudflare-rh/public/gameanything-glb-skin.mjs';
import {deformPlayerMesh} from '../cloudflare-rh/public/gameanything-rig.mjs';
import {playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++},reject=async f=>{await assert.rejects(f);n++},near=(a,b)=>ok(Math.abs(a-b)<1e-6);
function fixture(edit=()=>{},weightType=5126){
 const arrays=[],views=[],accessors=[];let offset=0;
 function add(values,type,ct,count,normalized=false){
  const width=ct===5121?1:ct===5123?2:4,byteLength=values.length*width,buf=new ArrayBuffer(Math.ceil(byteLength/4)*4),d=new DataView(buf);
  values.forEach((v,i)=>{if(ct===5126)d.setFloat32(i*width,v,true);else if(ct===5121)d.setUint8(i*width,v);else d.setUint16(i*width,v,true)});
  arrays.push(new Uint8Array(buf));views.push({buffer:0,byteOffset:offset,byteLength});offset+=buf.byteLength;
  accessors.push({bufferView:views.length-1,componentType:ct,type,count,...(normalized?{normalized:true}:{})});return accessors.length-1;
 }
 const I=[0,0,0,1],M=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],child=M.slice();child[12]=-1;
 const pos=add([0,0,0,2,0,0,0,2,0],'VEC3',5126,3),joints=add([0,0,0,0,1,0,0,0,1,0,0,0],'VEC4',5121,3);
 const factor=weightType===5126?1:weightType===5121?255:65535;
 const weights=add([factor,0,0,0,factor,0,0,0,factor,0,0,0],'VEC4',weightType,3,weightType!==5126);
 const ibm=add([...M,...child],'MAT4',5126,2),time=add([0,.5,1],'SCALAR',5126,3),rot=add([...I,0,0,Math.SQRT1_2,Math.SQRT1_2,...I],'VEC4',5126,3);
 const j={asset:{version:'2.0'},scenes:[{nodes:[0,1]}],nodes:[{mesh:0,skin:0},{children:[2]},{translation:[1,0,0]}],meshes:[{primitives:[{attributes:{POSITION:pos,JOINTS_0:joints,WEIGHTS_0:weights}}]}],buffers:[{byteLength:offset}],bufferViews:views,accessors,skins:[{joints:[1,2],skeleton:1,inverseBindMatrices:ibm}],animations:[{name:'idle',samplers:[{input:time,output:rot,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:2,path:'rotation'}}]}]};
 edit(j,arrays);let json=JSON.stringify(j);const enc=new TextEncoder();let jb=enc.encode(json);json+=' '.repeat((4-jb.length%4)%4);jb=enc.encode(json);
 const buf=new ArrayBuffer(28+jb.length+offset),d=new DataView(buf),u=(o,v)=>d.setUint32(o,v,true);u(0,0x46546c67);u(4,2);u(8,buf.byteLength);u(12,jb.length);u(16,0x4e4f534a);new Uint8Array(buf,20,jb.length).set(jb);u(20+jb.length,offset);u(24+jb.length,0x004e4942);
 let at=28+jb.length;for(const a of arrays){new Uint8Array(buf,at,a.length).set(a);at+=a.length}return buf;
}
for(const type of [5126,5121,5123]){
 const model=await importSkinnedGLB(fixture(()=>{},type));
 eq(model.rig.version,2);eq(model.rig.joints,[{parent:-1,pivot:[-.5,0,0]},{parent:0,pivot:[0,0,0]}]);eq(model.rig.weights,[[0,0,1],[1,1,1],[1,1,1]]);
 eq(model.rig.clips.idle.frames.map(f=>f.tick),[0,30,60]);const d=deformPlayerMesh(model.mesh,model.rig,{ticks:30});
 for(const [i,v] of [0,1,2,3,4,5,6,7,8].map((i)=>[i,[-.5,0,0,0,.5,0,-1,-.5,0][i]]))near(d.positions[i],v);
 const world=validateVoxel({...sampleVoxel,playerModel:model});eq(validateVoxel(world),world);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));
 const s={...createVoxelState(world),ticks:30};for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){
 const code=html.match(/<script>([\s\S]*)<\/script>/)[1],api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {playerModelVertices}')();eq(api.playerModelVertices(model,s),playerModelVertices(model,s));ok(html.includes('"version":2'));
 }
}
const skin=await importGLBSkinData(fixture());eq(skin.skin.pivots,[[0,0,0],[1,0,0]]);
bad(()=>parseStaticGLB(fixture()));await reject(()=>importTexturedGLB(fixture()));
for(const edit of [
 j=>j.nodes[0].translation=[1,0,0],j=>j.nodes[2].rotation=[0,0,0,1],j=>j.nodes[2].children=[1],j=>j.nodes[1].children=[],j=>j.skins[0].joints=[2,1],j=>j.skins[0].skeleton=2,j=>delete j.skins[0].inverseBindMatrices,j=>j.scenes[0].nodes=[0,2],j=>j.animations[0].name='run',j=>j.animations[0].channels[0].target.path='translation',j=>j.animations[0].samplers[0].interpolation='STEP',j=>j.animations[0].channels[0].target.node=0,j=>j.accessors[1].componentType=5126,j=>j.accessors[2].count=2,j=>j.accessors[3].count=1,j=>j.accessors[4].count=2,j=>j.extensionsUsed=['EXT_test'],j=>j.buffers[0].uri='https://example.com/model.bin',
 (j,a)=>new DataView(a[3].buffer).setFloat32(16*4+12*4,-2,true),
 (j,a)=>new DataView(a[4].buffer).setFloat32(4,.51,true),
 (j,a)=>new DataView(a[5].buffer).setFloat32(5*4,.25,true),
 (j,a)=>a[1][0]=2,
 (j,a)=>new DataView(a[2].buffer).setFloat32(0,.5,true)
])await reject(()=>importSkinnedGLB(fixture(edit)));
const two=await importSkinnedGLB(fixture((j,a)=>{const d=new DataView(a[2].buffer);a[1][1]=1;d.setFloat32(0,.25,true);d.setFloat32(4,.75,true)}));eq(two.rig.weights[0],[0,1,.25]);
console.log('GameAnything 受限GLB原生蒙皮：'+n+'项断言通过');
