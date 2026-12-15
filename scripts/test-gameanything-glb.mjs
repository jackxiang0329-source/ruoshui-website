import assert from 'node:assert/strict';
import {parseStaticGLB,validateStaticAsset,staticAssetProjection} from '../cloudflare-rh/public/gameanything-glb.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
function fixture(component=5123,edit=()=>{},positions=[0,0,0,1,0,0,0,1,0],indices=[0,1,2]){
 const width={5121:1,5123:2,5125:4}[component],pb=positions.length*4,ib=indices.length*width;
 const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:pb+ib}],bufferViews:[{buffer:0,byteLength:pb},{buffer:0,byteOffset:pb,byteLength:ib}],accessors:[{bufferView:0,componentType:5126,count:positions.length/3,type:'VEC3'},{bufferView:1,componentType:component,count:indices.length,type:'SCALAR'}]};
 edit(j);let json=JSON.stringify(j);json+=' '.repeat((4-json.length%4)%4);const jb=new TextEncoder().encode(json),bin=Math.ceil((pb+ib)/4)*4,buf=new ArrayBuffer(28+jb.length+bin),d=new DataView(buf),u=(o,x)=>d.setUint32(o,x,true);
 u(0,0x46546c67);u(4,2);u(8,buf.byteLength);u(12,jb.length);u(16,0x4e4f534a);new Uint8Array(buf,20,jb.length).set(jb);u(20+jb.length,bin);u(24+jb.length,0x004e4942);
 const start=28+jb.length;positions.forEach((v,i)=>d.setFloat32(start+i*4,v,true));indices.forEach((v,i)=>{const o=start+pb+i*width;if(width===1)d.setUint8(o,v);else if(width===2)d.setUint16(o,v,true);else d.setUint32(o,v,true)});
 return buf;
}
const expected={version:1,positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]};
for(const c of [5121,5123,5125])eq(parseStaticGLB(fixture(c)),expected);
eq(parseStaticGLB(fixture(5123,j=>{delete j.meshes[0].primitives[0].indices})),expected);
for(const edit of [
 j=>j.asset.version='1.0',j=>j.extensionsUsed=['KHR_draco_mesh_compression'],j=>j.buffers[0].uri='https://example.com/a.bin',j=>j.images=[{uri:'x'}],j=>j.nodes[0].translation=[1,0,0],j=>j.nodes[0].children=[0],j=>j.nodes.push({mesh:0}),j=>j.scenes[0].nodes=[1],j=>j.scene=1,j=>j.meshes[0].primitives[0].mode=1,j=>j.meshes[0].primitives[0].attributes.NORMAL=0,j=>j.meshes[0].primitives[0].material=0,j=>j.meshes[0].primitives[0].indices=9,j=>j.accessors[0].sparse={},j=>j.accessors[0].count=10001,j=>j.accessors[1].count=30001,j=>j.accessors[0].count=4,j=>j.accessors[0].componentType=5123,j=>j.accessors[1].componentType='5123',j=>j.accessors[1].normalized='false',j=>j.accessors[0].byteOffset=2,j=>j.bufferViews[0].byteLength=999999,j=>j.bufferViews[1].byteStride=4,j=>j.buffers[0].byteLength=1,j=>j.accessors[1].componentType='constructor'])bad(()=>parseStaticGLB(fixture(5123,edit)));
for(const [o,v] of [[0,0],[4,1],[8,1],[12,3],[16,0]]){const b=fixture();new DataView(b).setUint32(o,v,true);bad(()=>parseStaticGLB(b))}
bad(()=>parseStaticGLB(fixture().slice(0,-1)));bad(()=>parseStaticGLB(new ArrayBuffer(2*1024*1024+1)));bad(()=>parseStaticGLB(fixture(5123,()=>{},[0,0,0,1,0,0,0,1,0],[0,1,3])));bad(()=>parseStaticGLB(fixture(5123,()=>{},[0,0,0,NaN,0,0,0,1,0])));bad(()=>parseStaticGLB(fixture(5123,()=>{},[0,0,0,1e7,0,0,0,1,0])));bad(()=>parseStaticGLB(fixture(5123,()=>{},[0,0,0,1,0,0,2,0,0])));
const clean=validateStaticAsset(expected);eq(clean,expected);ok(clean.positions!==expected.positions);ok(clean.indices!==expected.indices);
for(const x of [{...expected,url:'x'},{...expected,indices:[0,1,-1]},{...expected,indices:[0,1,1.5]},{...expected,positions:[0,0,0,0,0,0,0,0,0]},{...expected,positions:[0,0,0,1,0,0,0,Infinity,0]}])bad(()=>validateStaticAsset(x));
for(let i=0;i<32;i++){const t=staticAssetProjection(clean,i*Math.PI/16,640,420);eq(t.length,1);ok(t[0].points.flat().every(Number.isFinite));ok(t[0].points.every(p=>p[0]>=0&&p[0]<=640&&p[1]>=0&&p[1]<=420))}
bad(()=>staticAssetProjection(clean,NaN,640,420));bad(()=>staticAssetProjection(clean,0,0,420));
console.log('GameAnything GLB 静态资产：'+n+'项断言通过');
