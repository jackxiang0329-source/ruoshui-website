import assert from 'node:assert/strict';
import {validatePlayerRig,rigAngles,deformPlayerMesh} from '../cloudflare-rh/public/gameanything-rig.mjs';
import {validatePlayerModel,playerModelVertices} from '../cloudflare-rh/public/gameanything-player-model.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {createPhysicsState,stepPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {voxelUVBatches} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
import {voxelDraft} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++},near=(a,b)=>ok(Math.abs(a-b)<1e-8);
const clip=(a,b)=>({duration:60,frames:[{tick:0,angles:[0,0]},{tick:30,angles:[a,b]},{tick:60,angles:[0,0]}]});
const raw={version:1,joints:[{parent:-1,pivot:[0,0,0],axis:'z'},{parent:0,pivot:[0,0,0],axis:'z'}],weights:[[0,0,1],[1,0,.5],[1,1,1]],clips:{idle:clip(0,90),walk:clip(90,90),jump:clip(0,-90)}};
const rig=validatePlayerRig(raw,3);eq(rig,raw);ok(rig.weights!==raw.weights);eq(rigAngles(rig,{ticks:15}),[0,45]);eq(rigAngles(rig,{ticks:30,moving:true}),[90,90]);eq(rigAngles(rig,{ticks:30,grounded:false,moving:true}),[0,-90]);eq(rigAngles(rig,{ticks:60}),[0,0]);eq(rigAngles(rig,{moves:2}),[0,48]);
for(const change of [{version:2},{extra:1},{joints:[]},{joints:[raw.joints[0],{...raw.joints[1],parent:1}]},{joints:[{...raw.joints[0],axis:'bad'}]},{weights:[[0,0,1],[1,2,.5],[0,0,1]]},{weights:[[0,0,2],[0,0,1],[0,0,1]]},{weights:Array(3)},{clips:{}},{clips:{idle:{...raw.clips.idle,duration:601}}},{clips:{idle:{duration:60,frames:[{tick:0,angles:[0,0]},{tick:60,angles:[1,0]}]}}},{clips:{idle:{duration:60,frames:[{tick:0,angles:[0,0]},{tick:0,angles:[0,0]},{tick:60,angles:[0,0]}]}}}])bad(()=>validatePlayerRig({...raw,...change},3));
const mesh={version:1,positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],normals:[1,0,0,1,0,0,1,0,0],uv:[0,0,1,0,0,1],texture:'ffffff'.repeat(1024)};
const d=deformPlayerMesh(mesh,rig,{ticks:30});
near(d.positions[3],.5);near(d.positions[4],.5);near(d.positions[6],-1);near(d.positions[7],0);
near(d.normals[3],Math.SQRT1_2);near(d.normals[4],Math.SQRT1_2);eq(d.uv,mesh.uv);eq(d.indices,mesh.indices);eq(deformPlayerMesh(mesh,rig,{ticks:0}).positions,mesh.positions);
const model=validatePlayerModel({mesh,rig,angle:0,scale:.6,color:'#ffffff'}),world=validateVoxel({...sampleVoxel,playerModel:model});
eq(validateVoxel(world),world);eq(voxelDraft(world),world);eq(verifyVoxel(world),verifyVoxel(sampleVoxel));eq(model.rig,rig);
const s=createPhysicsState(world),a=playerModelVertices(model,s),b=playerModelVertices(model,{...s,ticks:30});ok(a.some((v,i)=>Math.abs(v-b[i])>1e-6));
let p=s,q=createPhysicsState(sampleVoxel);
for(let i=0;i<120;i++){const input={east:i<40,south:i>=40,jump:i===15};p=stepPhysics(world,p,input);q=stepPhysics(sampleVoxel,q,input);eq(p,q);const v=playerModelVertices(model,p);ok(v.length>0&&v.every(Number.isFinite));for(let k=0;k<v.length;k+=9)near(Math.hypot(...v.slice(k+3,k+6)),1)}
const uv=voxelUVBatches(world,{...s,ticks:30});eq(uv.length,1);eq(uv[0].data.length,33);eq([0,1,2].flatMap(i=>Array.from(uv[0].data.slice(i*11+9,i*11+11))),mesh.uv);
const collapse={...rig,joints:[{parent:-1,pivot:[0,0,0],axis:'z'},{parent:0,pivot:[0,0,0],axis:'z'}],weights:Array.from({length:3},()=>[1,0,.5]),clips:{idle:clip(0,180)}};
const collapsed=validatePlayerModel({...model,rig:collapse});eq(playerModelVertices(collapsed,{...s,ticks:30}),playerModelVertices({...model,rig:undefined},s));
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('"rig"'));ok(html.includes('function deformPlayerMesh'));const code=html.match(/<script>([\s\S]*)<\/script>/)[1],api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {playerModelVertices,voxelUVBatches}')();eq(api.playerModelVertices(model,{...s,ticks:30}),b);eq(Array.from(api.voxelUVBatches(world,{...s,ticks:30})[0].data),Array.from(uv[0].data))}
console.log('GameAnything 本地骨骼与CPU蒙皮：'+n+'项断言通过');
