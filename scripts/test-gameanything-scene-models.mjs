import assert from 'node:assert/strict';
import {validateSceneModels,normalizeSceneMesh,sceneModelVertices} from '../cloudflare-rh/public/gameanything-scene-models.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {voxelDraft,paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const mesh={version:1,positions:[-3,2,-5,7,2,-5,1,8,3],indices:[0,1,2]},model={mesh,x:1,y:0,z:0,angle:0,scale:.6,color:'#AABBCC'};
const raw={...sampleVoxel,models:[model]},world=validateVoxel(raw),state=createVoxelState(world);
eq(world.models[0].color,'#aabbcc');eq(validateVoxel(world),world);eq(voxelDraft(world),world);
eq(verifyVoxel(world),verifyVoxel(sampleVoxel));eq(raw.models[0].mesh,mesh);ok(world.models[0].mesh!==mesh);
eq(paintVoxel(world,0,1,0,'#').models,world.models);bad(()=>paintVoxel(world,1,0,0,'#'));
for(const change of [{x:0},{x:3},{y:1},{z:3},{angle:-1},{angle:360},{angle:.5},{scale:0},{scale:1},{scale:NaN},{color:'red'},{extra:1}])bad(()=>validateSceneModels([{...model,...change}],sampleVoxel.layers));
bad(()=>validateSceneModels([model,model],sampleVoxel.layers));bad(()=>validateSceneModels(Array(4).fill(model),sampleVoxel.layers));
bad(()=>validateSceneModels([{...model,mesh:{...mesh,positions:Array(301).fill([0,0,0]).flat()}}],sampleVoxel.layers));
const many={...mesh,indices:Array(300).fill([0,1,2]).flat()};
bad(()=>validateSceneModels([{...model,mesh:many},{...model,mesh:many,x:0,y:1},{...model,mesh:many,x:2,y:1}],sampleVoxel.layers));
const v=sceneModelVertices(world,state);eq(v.length,27);ok(v.every(Number.isFinite));eq(voxelMesh(world,state).length,voxelMesh(sampleVoxel,state).length+27);
for(let a=0;a<360;a+=15){
 const w=validateVoxel({...raw,models:[{...model,angle:a}]});const verts=sceneModelVertices(w,state);
 for(let i=0;i<verts.length;i+=9){ok(Math.hypot(verts[i]-1.5,verts[i+2]-.5)<=.301);ok(verts[i+1]>=.09&&verts[i+1]<=.69);ok(Math.abs(Math.hypot(...verts.slice(i+3,i+6))-1)<1e-7)}
}
const high=validateVoxel({...sampleVoxel,models:[{...model,z:1,x:1,y:0}]});eq(sceneModelVertices(high,state),[]);eq(sceneModelVertices(high,{...state,pos:{...state.pos,z:1}}).length,27);
for(let i=1;i<=100;i++){const a={...mesh,positions:[-i*3,2,-5,i*7,2,-5,i,8,i*3]};const q=normalizeSceneMesh(a);eq(normalizeSceneMesh(q),q)}
for(const html of [standaloneVoxel(world,'webgl'),standalonePhysics(world)]){ok(html.includes('function sceneModelVertices'));ok(html.includes('"models":'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
console.log('GameAnything 场景模型：'+n+'项断言通过');
