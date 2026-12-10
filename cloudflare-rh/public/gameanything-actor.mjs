// Procedural rigid-part humanoid. Coordinates and angles are in local render units/radians.
export function actorPose(state){
 const facing=Number.isFinite(state.facing)?state.facing:0,phase=Number.isFinite(state.stride)?state.stride:0;
 const motion=state.grounded===false?'jump':state.won?'victory':state.moving===true?'walk':'idle';
 const swing=motion==='walk'?Math.sin(phase)*.65:0;
 return {motion,facing,armLeft:motion==='jump'?-1.05:motion==='victory'?-2.5:-swing,armRight:motion==='jump'?-1.05:motion==='victory'?-2.5:swing,legLeft:motion==='jump'?.28:swing,legRight:motion==='jump'?-.25:-swing};
}
// Each part has a joint pivot, local box center, dimensions and rotation about its local X axis.
export function actorParts(state){
 const p=actorPose(state),blue=[.23,.60,1],dark=[.16,.26,.40],skin=[.94,.76,.57],shoe=[.12,.18,.25];
 return [
 {pivot:[0,.46,0],center:[0,0,0],size:[.30,.30,.18],angle:0,color:blue},
 {pivot:[0,.68,0],center:[0,0,0],size:[.22,.22,.22],angle:0,color:skin},
 {pivot:[0,.68,.112],center:[-.05,.015,0],size:[.035,.035,.015],angle:0,color:dark},
 {pivot:[0,.68,.112],center:[.05,.015,0],size:[.035,.035,.015],angle:0,color:dark},
 ...[-1,1].flatMap((s,i)=>[
 {pivot:[s*.196,.56,0],center:[0,-.13,0],size:[.09,.26,.10],angle:i?p.armRight:p.armLeft,color:blue},
 {pivot:[s*.196,.56,0],center:[0,-.28,0],size:[.09,.08,.10],angle:i?p.armRight:p.armLeft,color:skin},
 {pivot:[s*.078,.31,0],center:[0,-.13,0],size:[.12,.26,.12],angle:i?p.legRight:p.legLeft,color:dark},
 {pivot:[s*.078,.31,0],center:[0,-.27,.025],size:[.13,.08,.19],angle:i?p.legRight:p.legLeft,color:shoe}
 ])
 ];
}
export function appendActorMesh(verts,state){
 const x=Number.isFinite(state.x)?state.x:state.pos.x+.5,z=Number.isFinite(state.y)?state.y:state.pos.y+.5,y=state.pos.z*1.6+.09+(Number.isFinite(state.height)?state.height:0);
 const yaw=actorPose(state).facing,cy=Math.cos(yaw),sy=Math.sin(yaw);
 const faces=[[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[0,1,5,4],[0,-1,0]],[[3,7,6,2],[0,1,0]]];
 for(const part of actorParts(state)){
  const [w,h,d]=part.size.map(v=>v/2),corners=[[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]];
  const ca=Math.cos(part.angle),sa=Math.sin(part.angle);
  function rotate(a){const b=[a[0],a[1]*ca-a[2]*sa,a[1]*sa+a[2]*ca];return b}
  function yawRotate(a){return [a[0]*cy+a[2]*sy,a[1],-a[0]*sy+a[2]*cy]}
  const p=corners.map(v=>yawRotate(rotate(v.map((q,i)=>q+part.center[i])).map((q,i)=>q+part.pivot[i])).map((q,i)=>q+[x,y,z][i]));
  for(const [ids,n] of faces){const normal=yawRotate(rotate(n));for(const i of [ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]])verts.push(...p[i],...normal,...part.color)}
 }
}
