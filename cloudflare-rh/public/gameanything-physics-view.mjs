import {rigAngles,rigSlerp,rigRotate,rigClipKind,rigRotations,advanceRigPose,rigPalette,deformPlayerMesh} from './gameanything-rig.mjs';
import {modelVertexTexture} from './gameanything-glb.mjs';
import {playerModelVertices} from './gameanything-player-model.mjs';
import {sceneModelVertices} from './gameanything-scene-models.mjs';
import {lanternUniform,updateCoinEffects,effectVertices} from './gameanything-effects.mjs';
import {validateTexture,textureBytes} from './gameanything-texture.mjs';
import {defaultVoxelMaterials,validateVoxelMaterials,voxelMaterialColors,voxelPatternUniforms} from './gameanything-materials.mjs';
import {validateVoxel,createVoxelState,voxelKey,voxelCell} from './gameanything-voxel.mjs';
import {createPhysicsState,canOccupy,stepPhysics,climbPhysics,advancePhysics,PHYSICS_DT,PHYSICS_RADIUS,PHYSICS_SPEED} from './gameanything-physics.mjs';
import {actorAppearance,actorPose,actorParts,appendActorMesh} from './gameanything-actor.mjs';
import {voxelMatrixMultiply,voxelPerspective,voxelLookAt,voxelCamera,voxelMesh,voxelUVBatches,createVoxelGL} from './gameanything-voxel-webgl.mjs';
// Mount owns all frame scheduling, input handlers and GPU resources.
export function mountPhysics(root,world){
 const doc=root.ownerDocument,win=doc.defaultView;
 const add=(tag,text,parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.append(e);return e};
 root.replaceChildren();let state=createPhysicsState(world),rigPose=world.playerModel?.rig?advanceRigPose(world.playerModel.rig,state):null,bursts=[],gpu=null,frame=null,last=null,acc=0,azimuth=Math.PI/4,disposed=false,running=false;
 const held=new Set(),pointers=new Map(),listeners=[];
 const on=(el,event,fn)=>{el.addEventListener(event,fn);listeners.push(()=>el.removeEventListener(event,fn))};
 add('h3',world.title);const status=add('p','');status.setAttribute('role','status');
 const canvas=add('canvas','');canvas.width=640;canvas.height=420;canvas.style.cssText='display:block;width:100%;max-width:640px';
 const map=add('pre','');map.style.whiteSpace='pre-wrap';
 const panel=add('div','');panel.tabIndex=0;panel.setAttribute('aria-label','连续移动控制区');panel.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 const resetInput=()=>{held.clear();pointers.clear()};
 function failGPU(){gpu?.dispose();gpu=null;canvas.style.display='none'}
 function show(){
  if(disposed)return;
  if(gpu){try{gpu.draw(world,{...state,bursts,rigPose},azimuth)}catch{failGPU()}}
  const p=state.pos;map.textContent=world.layers[p.z].map((r,y)=>[...r].map((c,x)=>p.x===x&&p.y===y?'@':c==='C'&&state.coins.includes(p.z+':'+y+':'+x)?'.':voxelCell(world,x,y,p.z)).join(' ')).join('\n');
  status.textContent=(state.won?'通关！':running?'试玩中':'已暂停')+' · 楼层 '+(p.z+1)+' · 金币 '+state.coins.length+'/'+world.layers.flat().join('').split('C').slice(1).length+' · 坐标 '+state.x.toFixed(2)+', '+state.y.toFixed(2)+' · 跳跃高度 '+state.height.toFixed(2)+' · '+(gpu?'WebGL':'文字地图');
 }
 function stop(){running=false;state={...state,moving:false};if(frame!==null)win.cancelAnimationFrame(frame);frame=null;last=null;acc=0;resetInput()}
 function tick(t){
  frame=null;if(disposed||!running)return;
  const elapsed=last===null?0:Math.max(0,(t-last)/1000);last=t;
  const actions=Object.fromEntries([...held,...pointers.values()].map(a=>[a,true]));
  const before=state,r=advancePhysics(world,state,actions,acc,elapsed);state=r.state;acc=r.accumulator;if(world.playerModel?.rig&&r.steps>0)rigPose=advanceRigPose(world.playerModel.rig,state,rigPose);const hadBursts=bursts.length>0;bursts=updateCoinEffects(world,before,state,bursts);
  if(state.won){bursts=[];stop();show();return}
  if(before.x!==state.x||before.y!==state.y||before.height!==state.height||before.coins.length!==state.coins.length||before.moving!==state.moving||before.grounded!==state.grounded||(gpu&&world.playerModel?.rig&&r.steps>0)||(gpu&&r.steps>0&&(hadBursts||bursts.length>0)))show();
  frame=win.requestAnimationFrame(tick);
 }
 function resume(){if(disposed||running||state.won||doc.hidden)return;running=true;last=null;acc=0;show();frame=win.requestAnimationFrame(tick)}
 function pause(){if(disposed)return;stop();show()}
 function climb(a){if(!running||disposed)return;const next=climbPhysics(world,state,a);if(next===state){status.textContent='请站在配对梯子中心并落地后上下楼。';return}state=next;show()}
 const keyMap={ArrowUp:'north',ArrowDown:'south',ArrowLeft:'west',ArrowRight:'east',KeyW:'north',KeyS:'south',KeyA:'west',KeyD:'east',Space:'jump'};
 const action=e=>Object.hasOwn(keyMap,e.code)?keyMap[e.code]:Object.hasOwn(keyMap,e.key)?keyMap[e.key]:null;
 on(panel,'keydown',e=>{if(!running)return;const a=action(e);if(a){e.preventDefault();held.add(a)}else if(['PageUp','PageDown'].includes(e.key)){e.preventDefault();if(!e.repeat)climb(e.key==='PageUp'?'up':'down')}});
 on(panel,'keyup',e=>{const a=action(e);if(a){e.preventDefault();held.delete(a)}});
 for(const [a,label] of [['north','北 ↑'],['south','南 ↓'],['west','西 ←'],['east','东 →'],['jump','跳跃']]){
  const b=add('button',label,panel);b.type='button';b.style.cssText='touch-action:none;min-height:44px';
  on(b,'pointerdown',e=>{if(!running||e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,a)});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])on(b,event,e=>pointers.delete(e.pointerId));
 }
 for(const [label,fn] of [['上楼',()=>climb('up')],['下楼',()=>climb('down')],['相机左旋',()=>{azimuth-=Math.PI/4;show()}],['相机右旋',()=>{azimuth+=Math.PI/4;show()}],['开始 / 继续',()=>{resume();panel.focus()}],['暂停',pause],['重开',()=>{stop();state=createPhysicsState(world);rigPose=world.playerModel?.rig?advanceRigPose(world.playerModel.rig,state):null;bursts=[];show();resume();panel.focus()}]]){
  const b=add('button',label,panel);b.type='button';b.style.minHeight='44px';on(b,'click',fn);
 }
 on(panel,'focusout',e=>{if(!panel.contains(e.relatedTarget))resetInput()});
 on(win,'blur',pause);on(doc,'visibilitychange',()=>{if(doc.hidden)pause()});
 on(canvas,'webglcontextlost',e=>{e.preventDefault();if(!disposed){failGPU();show()}});
 function dispose(){if(disposed)return;disposed=true;stop();gpu?.dispose();gpu=null;for(const off of listeners.splice(0))off()}
 on(win,'pagehide',e=>{if(e.persisted)pause();else dispose()});
 try{gpu=createVoxelGL(canvas)}catch{failGPU()}
 show();return dispose;
}
export function standalonePhysics(raw){
 const world=validateVoxel(raw),data=JSON.stringify(world).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 const code='const PHYSICS_DT='+PHYSICS_DT+',PHYSICS_RADIUS='+PHYSICS_RADIUS+',PHYSICS_SPEED='+PHYSICS_SPEED+';\n'+[voxelCell,createVoxelState,voxelKey,createPhysicsState,canOccupy,stepPhysics,climbPhysics,advancePhysics,voxelMatrixMultiply,voxelPerspective,voxelLookAt,voxelCamera,lanternUniform,updateCoinEffects,effectVertices,validateTexture,textureBytes,defaultVoxelMaterials,validateVoxelMaterials,voxelMaterialColors,voxelPatternUniforms,actorAppearance,actorPose,actorParts,appendActorMesh,modelVertexTexture,sceneModelVertices,rigAngles,rigSlerp,rigRotate,rigClipKind,rigRotations,advanceRigPose,rigPalette,deformPlayerMesh,playerModelVertices,voxelMesh,voxelUVBatches,createVoxelGL,mountPhysics].map(f=>f.toString()).join('\n');
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>弱水百宝箱 · 连续运动</title><style>body{font:18px/1.6 system-ui;max-width:700px;margin:auto;padding:16px}button{font:inherit;padding:10px}</style><main id="game"></main><script>'+code+'\nmountPhysics(document.getElementById("game"),'+data+');</script></html>';
}
