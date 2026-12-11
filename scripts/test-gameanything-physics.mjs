import assert from 'node:assert/strict';
import {sampleVoxel,validateVoxel,verifyVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {blankVoxel,paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {createPhysicsState,canOccupy,stepPhysics,climbPhysics,advancePhysics,PHYSICS_DT,PHYSICS_RADIUS} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const world=validateVoxel(sampleVoxel),start=createPhysicsState(world);
eq([start.x,start.y,start.height,start.grounded],[.5,.5,0,true]);
ok(!canOccupy(world,0,.5,0));ok(!canOccupy(world,1.5,1.5,0));ok(!canOccupy(world,NaN,.5,0));ok(!canOccupy(world,.5,.5,9));
let state=start;for(let i=0;i<100;i++)state=stepPhysics(world,state,{west:true});ok(state.x>=PHYSICS_RADIUS&&state.x<.27);
state=start;for(let i=0;i<25;i++)state=stepPhysics(world,state,{east:true});ok(Math.abs(state.x-1.5)<1e-8);
for(let i=0;i<100;i++)state=stepPhysics(world,state,{south:true,jump:true});ok(state.y<.8&&state.y>=.5);ok(state.grounded);eq(state.height,0);
state=stepPhysics(world,start,{jump:true});ok(!state.grounded&&state.height>0);
let max=state.height;for(let i=0;i<120;i++){state=stepPhysics(world,state,{jump:true});max=Math.max(max,state.height)}ok(max>.4&&max<.55);ok(state.grounded);eq(state.height,0);
state=stepPhysics(world,state,{});state=stepPhysics(world,state,{jump:true});ok(state.height>0);
const diag=stepPhysics(world,start,{east:true,south:true});ok(Math.abs(Math.hypot(diag.x-start.x,diag.y-start.y)-.04)<1e-9);
eq(climbPhysics(world,start,'up'),start);
let a=advancePhysics(world,start,{east:true},0,10);eq(a.steps,6);ok(Math.abs(a.state.x-.74)<1e-9);ok(a.accumulator<PHYSICS_DT);
const half=advancePhysics(world,start,{east:true},0,PHYSICS_DT/2);eq(half.steps,0);eq(advancePhysics(world,half.state,{east:true},half.accumulator,PHYSICS_DT/2).steps,1);bad(()=>advancePhysics(world,start,{},0,NaN));bad(()=>advancePhysics(world,start,{},-1,0));
function replay(raw){const w=validateVoxel(raw),route=verifyVoxel(w).route;let s=createPhysicsState(w);
 for(const action of route){
  if(action==='up'||action==='down'){const t=climbPhysics(w,s,action);ok(t!==s);s=t}
  else for(let i=0;i<25;i++){s=stepPhysics(w,s,{[action]:true});if(!canOccupy(w,s.x,s.y,s.pos.z))throw Error('碰撞穿透')}
 }
 ok(s.won);eq(s.coins.length,w.layers.flat().join('').split('C').length-1);return s
}
const completed=replay(world);eq(stepPhysics(world,completed,{east:true}),completed);
for(let w=3;w<=10;w++)for(let h=3;h<=10;h++)for(let z=2;z<=4;z++){let scene=blankVoxel(w,h,z);for(let i=0;i<z;i++)scene=paintVoxel(scene,1,1,i,'C');replay(scene)}
const oldMesh=voxelMesh(world,start),jump=stepPhysics(world,start,{jump:true}),newMesh=voxelMesh(world,jump);
eq(newMesh.length,oldMesh.length);ok(newMesh.some((v,i)=>i%9===1&&v>oldMesh[i]));ok([...newMesh].every(Number.isFinite));
console.log('GameAnything 连续物理：'+n+'项断言通过，192组场景尺寸');
