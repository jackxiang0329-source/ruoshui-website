import {createVoxelState,voxelKey,voxelCell} from './gameanything-voxel.mjs';
export const PHYSICS_DT=1/60,PHYSICS_RADIUS=.22,PHYSICS_SPEED=2.4;
export function createPhysicsState(world){
 const s=createVoxelState(world);
 return {...s,x:s.pos.x+.5,y:s.pos.y+.5,height:0,vy:0,grounded:true,jumpHeld:false,ticks:0,facing:0,stride:0,moving:false};
}
// Full-height walls and boundaries block the horizontal player footprint, including during a jump.
export function canOccupy(world,x,y,z){
 if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isInteger(z)||!world.layers[z])return false;
 const rows=world.layers[z],r=PHYSICS_RADIUS;
 for(let j=Math.floor(y-r);j<=Math.floor(y+r);j++)for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)
  if(!rows[j]?.[i]||voxelCell(world,i,j,z)==='#')return false;
 return true;
}
export function stepPhysics(world,state,input={}){
 if(state.won)return state;
 let {x,y,height,vy,grounded}=state,z=state.pos.z;
 const dx=Number(!!input.east)-Number(!!input.west),dy=Number(!!input.south)-Number(!!input.north),norm=Math.hypot(dx,dy)||1;
 const step=PHYSICS_SPEED*PHYSICS_DT/norm;
 if(canOccupy(world,x+dx*step,y,z))x+=dx*step;
 if(canOccupy(world,x,y+dy*step,z))y+=dy*step;
 const jumpHeld=!!input.jump;
 if(jumpHeld&&!state.jumpHeld&&grounded){vy=3.1;grounded=false}
 if(!grounded){vy-=9.8*PHYSICS_DT;height+=vy*PHYSICS_DT;if(height<=0){height=0;vy=0;grounded=true}}
 const pos={x:Math.floor(x),y:Math.floor(y),z},c=world.layers[z][pos.y][pos.x],key=voxelKey(pos);
 const centered=Math.hypot(x-pos.x-.5,y-pos.y-.5)<=.32;
 const coins=c==='C'&&centered&&grounded&&!state.coins.includes(key)?[...state.coins,key]:state.coins;
 const total=world.layers.flat().join('').split('C').length-1;
 const distance=Math.hypot(x-state.x,y-state.y),moving=distance>1e-9;
 const facing=moving?Math.atan2(x-state.x,y-state.y):state.facing,stride=(state.stride+distance*9)%(2*Math.PI);
 return {...state,pos,x,y,height,vy,grounded,jumpHeld,coins,facing,stride,moving,ticks:state.ticks+1,moves:state.moves+Number(voxelKey(state.pos)!==key),won:c==='G'&&centered&&grounded&&coins.length===total};
}
export function climbPhysics(world,state,direction){
 if(state.won||!state.grounded||!['up','down'].includes(direction))return state;
 const {x,y,z}=state.pos,dz=direction==='up'?1:-1;
 if(Math.hypot(state.x-x-.5,state.y-y-.5)>.25||world.layers[z][y][x]!=='L'||world.layers[z+dz]?.[y]?.[x]!=='L'||!canOccupy(world,x+.5,y+.5,z+dz))return state;
 return {...state,pos:{x,y,z:z+dz},x:x+.5,y:y+.5,moving:false,moves:state.moves+1};
}
// Accumulator clamps background/slow frames. No variable-timestep physics or unbounded catch-up.
export function advancePhysics(world,state,input,accumulator,elapsed){
 if(!Number.isFinite(accumulator)||accumulator<0||accumulator>=PHYSICS_DT+1e-9||!Number.isFinite(elapsed)||elapsed<0)throw Error('无效物理时间');
 let remaining=accumulator+Math.min(elapsed,.1),steps=0;
 while(remaining+1e-10>=PHYSICS_DT&&steps<6){state=stepPhysics(world,state,input);remaining=Math.max(0,remaining-PHYSICS_DT);steps++}
 return {state,accumulator:remaining%PHYSICS_DT,steps};
}
