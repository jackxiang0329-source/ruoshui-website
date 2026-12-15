import assert from 'node:assert/strict';
import {validatePlayerRig,rigSlerp,rigRotate,rigRotations,advanceRigPose,deformPlayerMesh} from '../cloudflare-rh/public/gameanything-rig.mjs';
import {validatePlayerModel,playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {createPhysicsState,stepPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++},near=(a,b)=>ok(Math.abs(a-b)<1e-8),vector=(a,b)=>a.forEach((v,i)=>near(v,b[i]));
const I=[0,0,0,1],z=a=>[0,0,Math.sin(a*Math.PI/360),Math.cos(a*Math.PI/360)],x=a=>[Math.sin(a*Math.PI/360),0,0,Math.cos(a*Math.PI/360)];
const clip=(a,b)=>({duration:60,frames:[{tick:0,rotations:[a]},{tick:30,rotations:[b]},{tick:60,rotations:[a]}]});
const raw={version:2,joints:[{parent:-1,pivot:[0,0,0]}],weights:[[0,0,1],[0,0,1],[0,0,1]],clips:{idle:clip(I,z(90)),walk:clip(z(90),z(180)),jump:clip(x(90),x(180))}};
const rig=validatePlayerRig(raw,3);eq(rig,raw);eq(validatePlayerRig(rig,3),rig);
for(const invalid of [{...raw,version:3},{...raw,joints:[{...raw.joints[0],axis:'z'}]},{...raw,clips:{idle:clip(I,[0,0,0,0])}},{...raw,clips:{idle:clip(I,[0,0,0,2])}},{...raw,clips:{idle:clip(I,[0,0,NaN,1])}},{...raw,clips:{idle:{...raw.clips.idle,frames:[{tick:0,rotations:[I]},{tick:60,rotations:[z(90)]}]}}}])bad(()=>validatePlayerRig(invalid,3));
const signed={...raw,clips:{idle:{...raw.clips.idle,frames:[{tick:0,rotations:[I]},{tick:60,rotations:[I.map(v=>-v)]}]}}};ok(validatePlayerRig(signed,3));
vector(rigRotate(z(90),[1,0,0]),[0,1,0]);vector(rigRotate(x(90),[0,1,0]),[0,0,1]);
vector(rigRotate(rigSlerp(z(170),z(-170),.5),[1,0,0]),[-1,0,0]);
for(let i=0;i<=100;i++){const t=i/100,q=rigSlerp(z(170),z(-170),t);near(Math.hypot(...q),1);vector(rigRotate(q,[1,0,0]),rigRotate(z(170+20*t),[1,0,0]));vector(rigRotate(rigSlerp(I,I.map(v=>-v),t),[1,2,3]),[1,2,3]);near(Math.hypot(...rigSlerp(I,z(.01),t)),1)}
vector(rigRotate(rigRotations(rig,{ticks:15})[0],[1,0,0]),[Math.SQRT1_2,Math.SQRT1_2,0]);
let pose=advanceRigPose(rig,{ticks:0});pose=advanceRigPose(rig,{ticks:15},pose);const old=pose.rotations;
pose=advanceRigPose(rig,{ticks:16,moving:true},pose);vector(pose.rotations[0],old[0]);eq(pose.kind,'walk');
pose=advanceRigPose(rig,{ticks:20,moving:true},pose);ok(pose.from!==null);near(Math.hypot(...pose.rotations[0]),1);
const interrupted=pose.rotations;pose=advanceRigPose(rig,{ticks:21,grounded:false},pose);vector(pose.rotations[0],interrupted[0]);eq(pose.kind,'jump');
pose=advanceRigPose(rig,{ticks:30,grounded:false},pose);eq(pose.from,null);vector(pose.rotations[0],rigRotations(rig,{},'jump',9)[0]);
pose=advanceRigPose(rig,{ticks:0},pose);eq(pose.kind,'idle');vector(pose.rotations[0],I);
const mesh={version:1,positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],normals:[1,0,0,1,0,0,1,0,0]};
const d=deformPlayerMesh(mesh,rig,{ticks:30});vector(d.positions,[0,0,0,0,1,0,-1,0,0]);vector(d.normals,[0,1,0,0,1,0,0,1,0]);
const model=validatePlayerModel({mesh,rig,angle:0,scale:.6,color:'#ffffff'}),world=validateVoxel({...sampleVoxel,playerModel:model});eq(validateVoxel(world),world);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));
let p=createPhysicsState(world),q=createPhysicsState(sampleVoxel),a=advanceRigPose(rig,p);
for(let i=0;i<150;i++){const input={east:i<40,south:i>90,jump:i===25};p=stepPhysics(world,p,input);q=stepPhysics(sampleVoxel,q,input);eq(p,q);a=advanceRigPose(rig,p,a);ok(a.rotations.flat().every(Number.isFinite));ok(playerModelVertices(model,{...p,rigPose:a}).every(Number.isFinite))}
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){const code=html.match(/<script>([\s\S]*)<\/script>/)[1],api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {rigSlerp,playerModelVertices}')();vector(api.rigSlerp(I,z(90),.5),rigSlerp(I,z(90),.5));eq(api.playerModelVertices(model,{...p,rigPose:a}),playerModelVertices(model,{...p,rigPose:a}));ok(html.includes('"version":2'))}
console.log('GameAnything 四元数与动作过渡：'+n+'项断言通过');
