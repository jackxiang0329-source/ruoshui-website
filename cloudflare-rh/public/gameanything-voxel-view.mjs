import {rigAngles,rigSlerp,rigRotate,rigClipKind,rigRotations,rigPalette,deformPlayerMesh} from './gameanything-rig.mjs';
import {modelVertexTexture} from './gameanything-glb.mjs';
import {playerModelVertices} from './gameanything-player-model.mjs';
import {sceneModelVertices} from './gameanything-scene-models.mjs';
import {lanternUniform,effectVertices} from './gameanything-effects.mjs';
import {validateTexture,textureBytes} from './gameanything-texture.mjs';
import {defaultVoxelMaterials,validateVoxelMaterials,voxelMaterialColors,voxelPatternUniforms} from './gameanything-materials.mjs';
import {actorAppearance,actorPose,actorParts,appendActorMesh} from './gameanything-actor.mjs';
import {voxelMatrixMultiply,voxelPerspective,voxelLookAt,voxelCamera,voxelMesh,voxelUVBatches,createVoxelGL} from './gameanything-voxel-webgl.mjs';
import {validateVoxel,createVoxelState,moveVoxel,voxelNeighbors,voxelKey,voxelCell} from './gameanything-voxel.mjs';
// Orthographic 3-axis projection. Floors above the player are hidden for inspection.
export function projectVoxel(x,y,z){return {x:(x-y)*24,y:(x+y)*12-z*56}}
export function drawVoxel(ctx,world,state,width,height){
 const h=world.layers[0].length,w=world.layers[0][0].length;
 const bounds=[projectVoxel(0,h,state.pos.z+1),projectVoxel(w,0,0),projectVoxel(0,0,state.pos.z+1),projectVoxel(w,h,0)];
 const minX=Math.min(...bounds.map(p=>p.x)),maxX=Math.max(...bounds.map(p=>p.x)),minY=Math.min(...bounds.map(p=>p.y)),maxY=Math.max(...bounds.map(p=>p.y));
 const scale=Math.min((width-20)/(maxX-minX),(height-20)/(maxY-minY)),ox=(width-(maxX+minX)*scale)/2,oy=(height-(maxY+minY)*scale)/2;
 ctx.fillStyle='#203240';ctx.fillRect(0,0,width,height);
 const face=(points,color)=>{ctx.beginPath();points.forEach(([x,y,z],i)=>{const p=projectVoxel(x,y,z);ctx[i===0?'moveTo':'lineTo'](ox+p.x*scale,oy+p.y*scale)});ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#263d48';ctx.stroke()};
 for(let z=0;z<=state.pos.z;z++){
  const cells=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)cells.push({x,y,z,c:voxelCell(world,x,y,z)});
  cells.sort((a,b)=>(a.x+a.y)-(b.x+b.y)||a.x-b.x);
  for(const {x,y,z,c} of cells){
   const raised=c==='#'?.72:.06,b=z,t=z+raised;
   face([[x+1,y,b],[x+1,y+1,b],[x+1,y+1,t],[x+1,y,t]],c==='#'?'#657d8a':'#344c55');
   face([[x,y+1,b],[x+1,y+1,b],[x+1,y+1,t],[x,y+1,t]],c==='#'?'#496371':'#2d414a');
   const player=state.pos.x===x&&state.pos.y===y&&state.pos.z===z;
   const color=player?'#71b9ff':c==='#'?'#94a9b4':c==='L'?'#c6a778':c==='G'?'#55c28d':c==='C'&&!state.coins.includes(voxelKey({x,y,z}))?'#f7d768':'#607a80';
   face([[x,y,t],[x+1,y,t],[x+1,y+1,t],[x,y+1,t]],color);
  }
 }
}
export function mountVoxel(root,world,mode='isometric'){
 if(!['isometric','webgl'].includes(mode))throw Error('未知空间渲染模式');
 const doc=root.ownerDocument,add=(tag,text,parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.append(e);return e};
 root.replaceChildren();let state=createVoxelState(world);
 add('h3',world.title);const status=add('p','');status.setAttribute('role','status');
 const canvas=add('canvas','画布不可用，请使用文字地图');canvas.width=640;canvas.height=420;canvas.style.cssText='display:block;width:100%;max-width:640px;background:#203240';canvas.tabIndex=0;canvas.setAttribute('aria-label','多层空间场景，方向键移动，Page Up 和 Page Down 上下楼');
 let gpu=null,azimuth=Math.PI/4,disposed=false;
 const fallback=mode==='webgl'?add('canvas','画布不可用，请使用文字地图'):canvas;
 if(fallback!==canvas){fallback.width=canvas.width;fallback.height=canvas.height;fallback.style.cssText=canvas.style.cssText;fallback.tabIndex=0;fallback.setAttribute('aria-label','等轴投影备用视图');fallback.style.display='none'}
 const ctx=fallback.getContext('2d'),map=add('pre','');map.style.whiteSpace='pre-wrap';
 const renderer=add('p','等轴投影');
 function failGPU(){gpu?.dispose();gpu=null;canvas.style.display='none';fallback.style.display='block';renderer.textContent='WebGL 不可用，已回退等轴投影；游戏状态保留。'}
 if(mode==='webgl'){try{gpu=createVoxelGL(canvas);renderer.textContent='WebGL 透视渲染 · 深度测试与方向光'}catch{failGPU()}}
 const lost=e=>{e.preventDefault();if(!disposed){failGPU();render()}};
 if(mode==='webgl')canvas.addEventListener('webglcontextlost',lost);

 const panel=add('div','');panel.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
 const buttons=[];for(const [action,label] of [['north','北 ↑'],['south','南 ↓'],['west','西 ←'],['east','东 →'],['up','上楼'],['down','下楼']]){const b=add('button',label,panel);b.type='button';b.style.minHeight='44px';b.onclick=()=>step(action);buttons.push([action,b])}
 if(mode==='webgl')for(const [delta,label] of [[-Math.PI/4,'相机左旋'],[Math.PI/4,'相机右旋']]){const b=add('button',label,panel);b.type='button';b.onclick=()=>{if(gpu){azimuth+=delta;render()}}}
 const reset=add('button','重开');reset.type='button';reset.onclick=()=>{if(disposed)return;state=createVoxelState(world);render();(gpu?canvas:fallback).focus()};
 function render(){if(disposed)return;if(gpu){try{gpu.draw(world,state,azimuth)}catch{failGPU()}}if(!gpu&&ctx)drawVoxel(ctx,world,state,fallback.width,fallback.height);map.textContent=world.layers[state.pos.z].map((row,y)=>[...row].map((c,x)=>state.pos.x===x&&state.pos.y===y?'@':c==='C'&&state.coins.includes(voxelKey({x,y,z:state.pos.z}))?'.':voxelCell(world,x,y,state.pos.z)).join(' ')).join('\n');
 const total=world.layers.flat().join('').split('C').length-1;status.textContent=(state.won?'通关！':'收集金币后抵达出口')+' · 楼层 '+(state.pos.z+1)+'/'+world.layers.length+' · 金币 '+state.coins.length+'/'+total+' · 步数 '+state.moves;
 const allowed=new Set(voxelNeighbors(world,state.pos).map(n=>n.action));buttons.forEach(([a,b])=>b.disabled=state.won||!allowed.has(a))}
 function step(a){if(disposed)return;const next=moveVoxel(world,state,a);if(next!==state){const dx=next.pos.x-state.pos.x,dy=next.pos.y-state.pos.y;state={...next,facing:dx||dy?Math.atan2(dx,dy):state.facing}}render()}
 const key=e=>{const a={ArrowUp:'north',ArrowDown:'south',ArrowLeft:'west',ArrowRight:'east',PageUp:'up',PageDown:'down'}[e.key];if(a){e.preventDefault();step(a)}};canvas.onkeydown=key;fallback.onkeydown=key;render();
 return ()=>{if(disposed)return;disposed=true;gpu?.dispose();gpu=null;if(mode==='webgl')canvas.removeEventListener('webglcontextlost',lost);canvas.onkeydown=null;fallback.onkeydown=null;buttons.forEach(([,b])=>{b.disabled=true;b.onclick=null});reset.disabled=true;reset.onclick=null};
}
export function standaloneVoxel(raw,mode='isometric'){
 if(!['isometric','webgl'].includes(mode))throw Error('未知空间渲染模式');
 const world=validateVoxel(raw),data=JSON.stringify(world).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>弱水百宝箱 · 多层空间探索</title><style>body{font:18px/1.6 system-ui;max-width:700px;margin:auto;padding:16px}button{font:inherit;padding:10px}</style><main id="game"></main><script>'+[voxelCell,voxelNeighbors,voxelKey,createVoxelState,moveVoxel,projectVoxel,drawVoxel,voxelMatrixMultiply,voxelPerspective,voxelLookAt,voxelCamera,lanternUniform,effectVertices,validateTexture,textureBytes,defaultVoxelMaterials,validateVoxelMaterials,voxelMaterialColors,voxelPatternUniforms,actorAppearance,actorPose,actorParts,appendActorMesh,modelVertexTexture,sceneModelVertices,rigAngles,rigSlerp,rigRotate,rigClipKind,rigRotations,rigPalette,deformPlayerMesh,playerModelVertices,voxelMesh,voxelUVBatches,createVoxelGL,mountVoxel].map(f=>f.toString()).join('\n')+'\nmountVoxel(document.getElementById("game"),'+data+','+JSON.stringify(mode)+');</script></html>';
}
