import assert from 'node:assert/strict';
import {validatePlayerModel,playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {voxelDraft,paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {createPhysicsState,stepPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const mesh={version:1,positions:[-2,0,-1,2,0,-1,0,4,2],indices:[0,1,2]},raw={mesh,angle:90,scale:.7,color:'#AABBCC'};
const model=validatePlayerModel(raw),world=validateVoxel({...sampleVoxel,playerModel:raw}),state=createVoxelState(world);
eq(model.color,'#aabbcc');eq(validatePlayerModel(model),model);eq(validateVoxel(world),world);eq(voxelDraft(world),world);eq(paintVoxel(world,0,1,0,'#').playerModel,model);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));ok(mesh!==model.mesh);
for(const change of [{angle:-1},{angle:360},{angle:1.1},{scale:0},{scale:.81},{scale:NaN},{color:'red'},{extra:1},{mesh:{...mesh,indices:[0,1,9]}},{mesh:{...mesh,indices:Array(301).fill([0,1,2]).flat()}}])bad(()=>validatePlayerModel({...raw,...change}));
const v=playerModelVertices(model,state);eq(v.length,27);ok(v.every(Number.isFinite));eq(voxelMesh(world,state).length,voxelMesh(sampleVoxel,state).length-12*324+27);
eq(Array.from(voxelMesh(world,state).slice(-27)),Array.from(new Float32Array(v)));
for(let a=0;a<360;a+=15){
 const s={...state,facing:a*Math.PI/180},p=playerModelVertices(model,s);
 for(let i=0;i<p.length;i+=9){ok(Math.hypot(p[i]-.5,p[i+2]-.5)<=.351);ok(p[i+1]>=.09&&p[i+1]<=.79);ok(Math.abs(Math.hypot(...p.slice(i+3,i+6))-1)<1e-7)}
}
const shifted=playerModelVertices(model,{...state,x:1.25,y:.75,height:.4,pos:{x:1,y:0,z:1}});
for(let i=0;i<v.length;i+=9){ok(Math.abs(shifted[i]-v[i]-.75)<1e-8);ok(Math.abs(shifted[i+1]-v[i+1]-2)<1e-8);ok(Math.abs(shifted[i+2]-v[i+2]-.25)<1e-8)}
let p=createPhysicsState(world),q=createPhysicsState(sampleVoxel);for(let i=0;i<120;i++){const input={east:i<40,south:i>=40,jump:i===15};p=stepPhysics(world,p,input);q=stepPhysics(sampleVoxel,q,input);eq(p,q)}
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('function playerModelVertices'));ok(html.includes('"playerModel":'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 静态玩家模型：'+n+'项断言通过');
