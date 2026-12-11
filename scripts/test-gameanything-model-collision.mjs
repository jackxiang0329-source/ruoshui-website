import assert from 'node:assert/strict';
import {validateGameReply,createGameHistory,revisionMessages} from '../cloudflare-rh/public/gameanything-ai-core.mjs';
import {createProject,exportProject,importProject} from '../cloudflare-rh/public/gameanything-projects.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState,voxelCell,moveVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {validateSceneModels} from '../cloudflare-rh/public/gameanything-scene-models.mjs';
import {voxelDraft,paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {createPhysicsState,stepPhysics,canOccupy,climbPhysics} from '../cloudflare-rh/public/gameanything-physics.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {drawVoxel,standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const model={mesh:{version:1,positions:[-1,0,-1,1,0,-1,0,1,1],indices:[0,1,2]},x:1,y:0,z:0,angle:0,scale:.5,color:'#abcdef'};
const legacy=validateVoxel({...sampleVoxel,models:[model]}),decor=validateVoxel({...sampleVoxel,models:[{...model,solid:false}]}),solid=validateVoxel({...sampleVoxel,models:[{...model,solid:true}]});
ok(!Object.hasOwn(legacy.models[0],'solid'));eq(decor.models[0].solid,false);eq(solid.models[0].solid,true);
eq(validateVoxel(solid),solid);eq(voxelDraft(solid),solid);eq(paintVoxel(solid,0,1,0,'.').models,solid.models);
for(const value of [0,1,null,'true',{},[]])bad(()=>validateSceneModels([{...model,solid:value}],sampleVoxel.layers));
eq(voxelCell(legacy,1,0,0),'.');eq(voxelCell(decor,1,0,0),'.');eq(voxelCell(solid,1,0,0),'#');eq(voxelCell(solid,1,0,1),'.');eq(voxelCell(solid,1,1,0),'#');eq(voxelCell(solid,-1,0,0),undefined);
eq(solid.layers,sampleVoxel.layers);eq(verifyVoxel(legacy),verifyVoxel(sampleVoxel));eq(verifyVoxel(decor),verifyVoxel(sampleVoxel));
const s=createVoxelState(solid);eq(moveVoxel(solid,s,'east'),s);eq(moveVoxel(legacy,s,'east').pos,{x:1,y:0,z:0});
bad(()=>validateVoxel({...sampleVoxel,models:[{...model,solid:true},{...model,x:0,y:1,solid:true}]}));
bad(()=>paintVoxel(solid,1,0,0,'C'));
ok(!canOccupy(solid,1.5,.5,0));ok(canOccupy(decor,1.5,.5,0));ok(canOccupy(solid,1.5,.5,1));
let p=createPhysicsState(solid);for(let i=0;i<180;i++){p=stepPhysics(solid,p,{east:true,jump:i%50===0});ok(p.x<.8&&p.pos.x===0&&canOccupy(solid,p.x,p.y,p.pos.z))}
const route=verifyVoxel(solid);ok(route.won);ok(route.route[0]==='south');let d=s;p=createPhysicsState(solid);
for(const action of route.route){
 d=moveVoxel(solid,d,action);ok(voxelCell(solid,d.pos.x,d.pos.y,d.pos.z)!=='#');
 if(action==='up'||action==='down'){const next=climbPhysics(solid,p,action);ok(next!==p);p=next}
 else for(let i=0;i<25;i++){p=stepPhysics(solid,p,{[action]:true});ok(canOccupy(solid,p.x,p.y,p.pos.z))}
}
ok(d.won&&p.won);eq(p.coins.length,route.coins);
const old=voxelMesh(decor,s),mesh=voxelMesh(solid,s);eq(mesh.length,old.length);
const changed=[];for(let i=0;i<mesh.length;i++)if(mesh[i]!==old[i])changed.push(i);ok(changed.length===108&&changed.every(i=>i%9>=6));
const fills=[];const ctx={fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){fills.push(this.fillStyle)},stroke(){}};
drawVoxel(ctx,solid,s,640,420);eq(fills.filter(c=>c==='#94a9b4').length,2);
for(const html of [standaloneVoxel(solid,'isometric'),standaloneVoxel(solid,'webgl'),standalonePhysics(solid)]){
 ok(html.includes('"solid":true'));ok(html.includes('function voxelCell'));ok(html.includes("connect-src 'none'"));
 const code=html.match(/<script>([\s\S]*)<\/script>/)[1],end=code.lastIndexOf('\nmount');
 const api=new Function(code.slice(0,end)+'\nreturn {voxelCell,'+(html.includes('function canOccupy')?'canOccupy':'moveVoxel')+'}')();
 eq(api.voxelCell(solid,1,0,0),'#');if(api.canOccupy)ok(!api.canOccupy(solid,1.5,.5,0));else eq(api.moveVoxel(solid,s,'east'),s);
}
const checked=validateGameReply('voxel',JSON.stringify(solid)).game;eq(checked,solid);
const project=createProject('solid-test','碰撞模型','voxel',solid,1);eq(importProject(exportProject(project),'copy').versions[0].game,solid);
const history=createGameHistory();history.commit('voxel',JSON.stringify(solid));
bad(()=>history.commit('voxel',JSON.stringify({...sampleVoxel,models:[{...model,solid:true},{...model,x:0,y:1,solid:true}]})));eq(history.current().game,solid);
const messages=revisionMessages('voxel',solid,'改颜色');ok(messages[0].content.includes('整格不可穿越'));eq(JSON.parse(messages[1].content).game,solid);
console.log('GameAnything 模型整格碰撞：'+n+'项断言通过');
