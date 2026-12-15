// Procedural rigid-part humanoid. Coordinates and angles are in local render units/radians.
export function actorPose(state){
 const facing=Number.isFinite(state.facing)?state.facing:0,phase=Number.isFinite(state.stride)?state.stride:0;
 const motion=state.grounded===false?'jump':state.won?'victory':state.moving===true?'walk':'idle';
 const swing=motion==='walk'?Math.sin(phase)*.65:0;
 return {motion,facing,armLeft:motion==='jump'?-1.05:motion==='victory'?-2.5:-swing,armRight:motion==='jump'?-1.05:motion==='victory'?-2.5:swing,legLeft:motion==='jump'?.28:swing,legRight:motion==='jump'?-.25:-swing};
}
export function actorAppearance(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('角色外观须为对象');
 const defaults={shirt:'#3b99ff',pants:'#294266',skin:'#f0c291',shoes:'#1f2e40',accent:'#f6cc65',accessory:'none'};
 if(Object.keys(raw).some(k=>!Object.hasOwn(defaults,k)))throw Error('未知角色外观字段');
 const out={...defaults};
 for(const k of ['shirt','pants','skin','shoes','accent'])if(Object.hasOwn(raw,k)){if(typeof raw[k]!=='string'||!/^#[0-9a-fA-F]{6}$/.test(raw[k]))throw Error('角色颜色无效');out[k]=raw[k].toLowerCase()}
 if(Object.hasOwn(raw,'accessory')){if(!['none','cap','pack','helmet'].includes(raw.accessory))throw Error('未知角色配件');out.accessory=raw.accessory}
 return out;
}
export function actorPreset(name){
 const presets={explorer:{shirt:'#3979b8',pants:'#30445c',accessory:'pack'},scholar:{shirt:'#7757ab',pants:'#424454',accessory:'cap'},engineer:{shirt:'#ce7938',pants:'#344659',accessory:'helmet'}};
 if(!Object.hasOwn(presets,name))throw Error('未知角色预设');
 return actorAppearance(presets[name]);
}
// Each part has a joint pivot, local box center, dimensions and rotation about its local X axis.
export function actorParts(state,appearance){
 const p=actorPose(state),a=appearance===undefined?null:actorAppearance(appearance),rgb=k=>[1,3,5].map(i=>parseInt(a[k].slice(i,i+2),16)/255);
 const blue=a?rgb('shirt'):[.23,.60,1],dark=a?rgb('pants'):[.16,.26,.40],skin=a?rgb('skin'):[.94,.76,.57],shoe=a?rgb('shoes'):[.12,.18,.25];
 const parts=[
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
 if(a&&a.accessory!=='none'){
  const accent=rgb('accent');
  if(a.accessory==='pack')parts.push({pivot:[0,.46,-.15],center:[0,0,0],size:[.23,.25,.12],angle:0,color:accent});
  else if(a.accessory==='cap')parts.push({pivot:[0,.797,0],center:[0,0,0],size:[.25,.055,.25],angle:0,color:accent},{pivot:[0,.78,.15],center:[0,0,0],size:[.23,.025,.12],angle:0,color:accent});
  else parts.push({pivot:[0,.77,0],center:[0,0,0],size:[.25,.10,.25],angle:0,color:accent});
 }
 return parts;
}
export function appendActorMesh(verts,state,appearance){
 const x=Number.isFinite(state.x)?state.x:state.pos.x+.5,z=Number.isFinite(state.y)?state.y:state.pos.y+.5,y=state.pos.z*1.6+.09+(Number.isFinite(state.height)?state.height:0);
 const yaw=actorPose(state).facing,cy=Math.cos(yaw),sy=Math.sin(yaw);
 const faces=[[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[0,1,5,4],[0,-1,0]],[[3,7,6,2],[0,1,0]]];
 for(const part of actorParts(state,appearance)){
  const [w,h,d]=part.size.map(v=>v/2),corners=[[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]];
  const ca=Math.cos(part.angle),sa=Math.sin(part.angle);
  function rotate(a){const b=[a[0],a[1]*ca-a[2]*sa,a[1]*sa+a[2]*ca];return b}
  function yawRotate(a){return [a[0]*cy+a[2]*sy,a[1],-a[0]*sy+a[2]*cy]}
  const p=corners.map(v=>yawRotate(rotate(v.map((q,i)=>q+part.center[i])).map((q,i)=>q+part.pivot[i])).map((q,i)=>q+[x,y,z][i]));
  for(const [ids,n] of faces){const normal=yawRotate(rotate(n));for(const i of [ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]])verts.push(...p[i],...normal,...part.color)}
 }
}
