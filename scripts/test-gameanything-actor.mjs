import assert from 'node:assert/strict';
import {sampleVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {createPhysicsState,stepPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {actorPose,actorParts,appendActorMesh} from '../cloudflare-rh/public/gameanything-actor.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++};
const idle=createPhysicsState(sampleVoxel);
eq(actorPose(idle).motion,'idle');eq(actorPose(createVoxelState(sampleVoxel)).motion,'idle');
const moved=stepPhysics(sampleVoxel,idle,{east:true});eq(actorPose(moved).motion,'walk');ok(Math.abs(actorPose(moved).facing-Math.PI/2)<1e-8);ok(moved.stride>0);
const stopped=stepPhysics(sampleVoxel,moved,{});eq(actorPose(stopped).motion,'idle');eq(stopped.stride,moved.stride);eq(stopped.facing,moved.facing);
const jump=stepPhysics(sampleVoxel,idle,{jump:true});eq(actorPose(jump).motion,'jump');eq(actorPose({...idle,won:true}).motion,'victory');
let blocked=idle;for(let i=0;i<100;i++)blocked=stepPhysics(sampleVoxel,blocked,{west:true});eq(actorPose(blocked).motion,'idle');eq(stepPhysics(sampleVoxel,blocked,{west:true}).stride,blocked.stride);
const walk={...moved,stride:Math.PI/2};const pose=actorPose(walk);ok(pose.armLeft<0&&pose.armRight>0);ok(pose.legLeft>0&&pose.legRight<0);
const states=[idle,walk,jump,{...idle,won:true},{...idle,facing:Math.PI},{...idle,facing:NaN,stride:Infinity}];
for(const s of states){
 const parts=actorParts(s),verts=[];appendActorMesh(verts,s);
 eq(parts.length,12);eq(verts.length,12*324);ok(verts.every(Number.isFinite));
 for(let i=0;i<verts.length;i+=9){ok(Math.abs(Math.hypot(...verts.slice(i+3,i+6))-1)<1e-7);ok(verts.slice(i+6,i+9).every(v=>v>=0&&v<=1))}
}
const a=[],b=[];appendActorMesh(a,idle);appendActorMesh(b,{...idle,height:.4});for(let i=0;i<a.length;i+=9){ok(Math.abs(b[i+1]-a[i+1]-.4)<1e-8);eq(b[i],a[i]);eq(b[i+2],a[i+2]);eq(b.slice(i+3,i+9),a.slice(i+3,i+9))}
ok(voxelMesh(sampleVoxel,walk).length===voxelMesh(sampleVoxel,idle).length);
for(const html of [standaloneVoxel(sampleVoxel,'webgl'),standalonePhysics(sampleVoxel)]){ok(html.includes('function actorPose'));ok(html.includes('function appendActorMesh'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 程序化角色：'+n+'项断言通过');
