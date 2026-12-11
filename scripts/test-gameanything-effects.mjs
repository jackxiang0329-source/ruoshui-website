import assert from 'node:assert/strict';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {validateVoxelMaterials} from '../cloudflare-rh/public/gameanything-materials.mjs';
import {lanternUniform,updateCoinEffects,effectVertices} from '../cloudflare-rh/public/gameanything-effects.mjs';
import {createPhysicsState,stepPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const world=validateVoxel({...sampleVoxel,materials:{lighting:'lantern',sparks:true}}),initial=createPhysicsState(world);
eq(world.materials.lighting,'lantern');eq(world.materials.sparks,true);
for(const v of [{lighting:'unknown'},{sparks:1},{sparks:'true'},{lighting:null}])bad(()=>validateVoxelMaterials(v));
eq(verifyVoxel(world),verifyVoxel(sampleVoxel));
eq(lanternUniform(sampleVoxel,createVoxelState(sampleVoxel)),[.5,.95,.5,0]);
eq(lanternUniform(world,initial),[.5,.95,.5,1]);
const moved=stepPhysics(world,initial,{east:true,jump:true});ok(lanternUniform(world,moved)[0]>.5);ok(lanternUniform(world,moved)[1]>.95);
let prev=initial,next=initial,bursts=[];
for(let i=0;i<50;i++){prev=next;next=stepPhysics(world,next,{east:true});bursts=updateCoinEffects(world,prev,next,bursts)}
eq(next.coins.length,1);eq(bursts.length,1);eq(bursts[0].floor,0);eq(bursts[0].x,2.5);
const b=bursts[0],at={...next,bursts,ticks:b.tick},later={...at,ticks:b.tick+18};
const v=effectVertices(world,at),w=effectVertices(world,later);
eq(v.length,10*8*3*9);eq(w.length,v.length);ok(v.every(Number.isFinite));ok(w.every(Number.isFinite));ok(w.some((a,i)=>a!==v[i]));eq(effectVertices(world,at),v);
for(let i=0;i<w.length;i+=9){ok(Math.abs(Math.hypot(...w.slice(i+3,i+6))-1)<1e-7);ok(w.slice(i+6,i+9).every(x=>x>=0&&x<=1))}
eq(effectVertices(world,{...at,ticks:b.tick+36}),[]);eq(effectVertices(world,{...at,pos:{...at.pos,z:1}}),[]);eq(effectVertices(sampleVoxel,at),[]);
eq(updateCoinEffects(world,next,{...next,ticks:b.tick+36},bursts),[]);eq(updateCoinEffects(sampleVoxel,prev,next,bursts),[]);
eq(updateCoinEffects(world,next,next,Array(8).fill(b)).length,4);eq(effectVertices(world,{...at,bursts:Array(8).fill(b)}).length,v.length*4);
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('"lighting":"lantern"'));ok(html.includes('"sparks":true'));ok(html.includes('function effectVertices'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 动态光照与粒子：'+n+'项断言通过');
