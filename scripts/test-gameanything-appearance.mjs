import assert from 'node:assert/strict';
import {actorAppearance,actorPreset,actorParts,appendActorMesh} from '../cloudflare-rh/public/gameanything-actor.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel,createVoxelState} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {paintVoxel} from '../cloudflare-rh/public/gameanything-voxel-editor.mjs';
import {voxelMesh} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standaloneVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const state=createVoxelState(sampleVoxel),base=voxelMesh(sampleVoxel,state);
eq(actorParts(state).length,12);
for(const raw of [null,[],{shirt:'red'},{shirt:'#xyzxyz'},{accessory:'url'},{url:'https://example.com'},JSON.parse('{"__proto__":{}}')])bad(()=>actorAppearance(raw));
bad(()=>actorPreset('constructor'));bad(()=>actorPreset('unknown'));
for(const [name,kind,count] of [['explorer','pack',13],['scholar','cap',14],['engineer','helmet',13]]){
 const a=actorPreset(name);eq(a.accessory,kind);eq(actorParts(state,a).length,count);
 const w=validateVoxel({...sampleVoxel,materials:{actor:a,lighting:'lantern',sparks:true}});
 eq(w.materials.actor,a);eq(paintVoxel(w,1,0,0,'C').materials.actor,a);eq(verifyVoxel(w),verifyVoxel(sampleVoxel));
 const mesh=voxelMesh(w,state);eq(mesh.length,base.length+(count-12)*324);
 const v=[];appendActorMesh(v,state,a);eq(v.length,count*324);ok(v.every(Number.isFinite));
 for(let i=0;i<v.length;i+=9){ok(Math.abs(Math.hypot(...v.slice(i+3,i+6))-1)<1e-7);ok(v.slice(i+6,i+9).every(x=>x>=0&&x<=1))}
 for(const html of [standaloneVoxel(w,'webgl'),standalonePhysics(w)]){ok(html.includes('"accessory":"'+kind+'"'));ok(html.includes('function actorAppearance'));ok(html.includes("connect-src 'none'"));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
}
const a=actorAppearance({shirt:'#FF0000',pants:'#00ff00',skin:'#FFFFFF',shoes:'#000000',accent:'#123456'});eq(a.shirt,'#ff0000');eq(actorParts(state,a)[0].color,[1,0,0]);eq(actorParts(state,a)[1].color,[1,1,1]);eq(actorParts(state,a)[6].color,[0,1,0]);
console.log('GameAnything 角色外观：'+n+'项断言通过');
