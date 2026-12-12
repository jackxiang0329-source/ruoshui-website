// Bounded, deterministic cosmetic effects. They never alter collision or rewards.
export function lanternUniform(world,state){
 const enabled=world.materials?.lighting==='lantern';
 return [Number.isFinite(state.x)?state.x:state.pos.x+.5,state.pos.z*1.6+.95+(Number.isFinite(state.height)?state.height:0),Number.isFinite(state.y)?state.y:state.pos.y+.5,enabled?1:0];
}
export function updateCoinEffects(world,previous,next,bursts){
 if(world.materials?.sparks!==true)return [];
 const tick=next.ticks;
 if(!Number.isInteger(tick)||tick<0)return [];
 const active=bursts.filter(b=>tick-b.tick>=0&&tick-b.tick<36);
 const prior=new Set(previous.coins);
 for(const key of next.coins)if(!prior.has(key)){
  const [z,y,x]=key.split(':').map(Number);
  if([z,y,x].every(Number.isInteger)&&world.layers[z]?.[y]?.[x]==='C')active.push({x:x+.5,y:z*1.6+.25,z:y+.5,tick,floor:z});
 }
 return active.slice(-4);
}
export function effectVertices(world,state){
 const out=[];
 if(world.materials?.sparks!==true||!Array.isArray(state.bursts)||!Number.isInteger(state.ticks))return out;
 for(const b of state.bursts.slice(-4)){
  const age=(state.ticks-b.tick)/60;
  if(b.floor!==state.pos.z||age<0||age>=.6||![b.x,b.y,b.z,age].every(Number.isFinite))continue;
  for(let i=0;i<10;i++){
   const a=i*2.39996323,r=age*(.65+(i%3)*.18),x=b.x+Math.cos(a)*r,z=b.z+Math.sin(a)*r,y=b.y+age*(1.2+(i%4)*.12)-1.3*age*age;
   const s=.055*(1-age/.6),p=[[x+s,y,z],[x-s,y,z],[x,y+s,z],[x,y-s,z],[x,y,z+s],[x,y,z-s]];
   const color=[1,.72+.20*(1-age/.6),.18];
   for(const ids of [[0,2,4],[4,2,1],[1,2,5],[5,2,0],[0,4,3],[4,1,3],[1,5,3],[5,0,3]]){
    const u=p[ids[1]].map((q,j)=>q-p[ids[0]][j]),v=p[ids[2]].map((q,j)=>q-p[ids[0]][j]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
    if(l>0)for(const j of ids)out.push(...p[j],...n.map(q=>q/l),...color);
   }
  }
 }
 return out;
}
