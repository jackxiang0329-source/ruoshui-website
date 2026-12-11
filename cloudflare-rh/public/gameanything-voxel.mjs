import {validatePlayerModel} from './gameanything-player-model.mjs';
import {validateSceneModels} from './gameanything-scene-models.mjs';
import {validateVoxelMaterials} from './gameanything-materials.mjs';
// Three-axis discrete voxel puzzle. Vertical movement requires paired ladder cells.
export const sampleVoxel={version:1,title:'双层空间探索',layers:[['S.C','.#.','..L'],['G..','.#.','C.L']]};
// Effective cell: a solid model blocks a complete cell, at any jump height.
export function voxelCell(world,x,y,z){
 const c=world.layers[z]?.[y]?.[x];
 return c==='.'&&(world.models??[]).some(m=>m.solid===true&&m.x===x&&m.y===y&&m.z===z)?'#':c;
}
export function voxelNeighbors(world,pos){
 const {x,y,z}=pos,levels=world.layers,w=levels[0][0].length,h=levels[0].length;
 const directions={east:[1,0,0],west:[-1,0,0],south:[0,1,0],north:[0,-1,0],up:[0,0,1],down:[0,0,-1]};
 const out=[];
 for(const [action,[dx,dy,dz]] of Object.entries(directions)){
  const p={x:x+dx,y:y+dy,z:z+dz};
  if(p.x<0||p.x>=w||p.y<0||p.y>=h||p.z<0||p.z>=levels.length||voxelCell(world,p.x,p.y,p.z)==='#')continue;
  if(dz&&(levels[z][y][x]!=='L'||levels[p.z][p.y][p.x]!=='L'))continue;
  out.push({action,pos:p});
 }
 return out;
}
export function voxelKey(p){return p.z+':'+p.y+':'+p.x}
export function validateVoxel(raw){
 if(!raw||raw.version!==1||typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>100||!Array.isArray(raw.layers)||raw.layers.length<2||raw.layers.length>4)throw Error('需要版本1、标题和2—4层地图');
 const h=raw.layers[0]?.length,w=raw.layers[0]?.[0]?.length;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||w>10||h<3||h>10||raw.layers.some(l=>!Array.isArray(l)||l.length!==h||l.some(r=>typeof r!=='string'||r.length!==w||!/^[.#SCGL]+$/.test(r))))throw Error('各层须等宽等高3—10格，仅允许 . # S C G L');
 const world={version:1,title:raw.title.trim(),layers:raw.layers.map(l=>l.slice())};
 if(Object.hasOwn(raw,'materials'))world.materials=validateVoxelMaterials(raw.materials);
 if(Object.hasOwn(raw,'models'))world.models=validateSceneModels(raw.models,world.layers);
 if(Object.hasOwn(raw,'playerModel'))world.playerModel=validatePlayerModel(raw.playerModel);
 const starts=[],goals=[],coins=[];
 for(let z=0;z<world.layers.length;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const c=world.layers[z][y][x],p={x,y,z};
  if(c==='S')starts.push(p);if(c==='G')goals.push(p);if(c==='C')coins.push(p);
  if(c==='L'&&world.layers[z-1]?.[y]?.[x]!=='L'&&world.layers[z+1]?.[y]?.[x]!=='L')throw Error('梯子必须与上一层或下一层同坐标的梯子配对');
 }
 if(starts.length!==1||goals.length!==1)throw Error('全场景必须有唯一出生点和出口');
 const visited=new Set([voxelKey(starts[0])]),queue=[starts[0]];
 for(let i=0;i<queue.length;i++)for(const {pos} of voxelNeighbors(world,queue[i])){const k=voxelKey(pos);if(!visited.has(k)){visited.add(k);queue.push(pos)}}
 if([...goals,...coins].some(p=>!visited.has(voxelKey(p))))throw Error('出口或金币不可达');
 if(new Set(queue.map(p=>p.z)).size!==world.layers.length)throw Error('存在无法到达的楼层');
 return world;
}
export function createVoxelState(world){
 let pos;for(let z=0;z<world.layers.length;z++)for(let y=0;y<world.layers[z].length;y++){const x=world.layers[z][y].indexOf('S');if(x>=0)pos={x,y,z}}
 return {pos,coins:[],moves:0,won:false};
}
export function moveVoxel(world,state,action){
 if(state.won)return state;
 const next=voxelNeighbors(world,state.pos).find(n=>n.action===action);
 if(!next)return state;
 const pos=next.pos,c=world.layers[pos.z][pos.y][pos.x],key=voxelKey(pos);
 const coins=c==='C'&&!state.coins.includes(key)?[...state.coins,key]:state.coins;
 const total=world.layers.flat().join('').split('C').length-1;
 return {pos,coins,moves:state.moves+1,won:c==='G'&&coins.length===total};
}
export function verifyVoxel(raw){
 const world=validateVoxel(raw);let state=createVoxelState(world);const route=[];
 const total=world.layers.flat().join('').split('C').length-1;
 while(!state.won){
  const seekCoin=state.coins.length<total,queue=[state.pos],prev=new Map([[voxelKey(state.pos),null]]);let target=null;
  for(let i=0;i<queue.length;i++){const p=queue[i],k=voxelKey(p),c=world.layers[p.z][p.y][p.x];
   if(seekCoin?c==='C'&&!state.coins.includes(k):c==='G'){target=k;break}
   for(const n of voxelNeighbors(world,p)){const nk=voxelKey(n.pos);if(!prev.has(nk)){prev.set(nk,{key:k,action:n.action});queue.push(n.pos)}}
  }
  if(target===null)throw Error('未找到通关路线');
  const actions=[];for(let p=target;prev.get(p);p=prev.get(p).key)actions.push(prev.get(p).action);
  if(!actions.length)throw Error('路线停滞');
  for(const action of actions.reverse()){const next=moveVoxel(world,state,action);if(next===state)throw Error('路线碰撞');state=next;route.push(action)}
  if(route.length>160000)throw Error('路线超过安全限额');
 }
 return {won:true,coins:state.coins.length,moves:state.moves,route};
}
