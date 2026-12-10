// Portable local rig format, deliberately not glTF skins/animations.
// Pivots use the normalized player mesh coordinate system. Two influences per vertex.
export function validatePlayerRig(raw,count){
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!exact(raw,['version','joints','weights','clips'])||raw.version!==1||!Number.isInteger(count)||count<3||count>300||!Array.isArray(raw.joints)||raw.joints.length<1||raw.joints.length>8||!Array.isArray(raw.weights)||raw.weights.length!==count)throw Error('骨骼结构或规模无效');
 const joints=Array.from(raw.joints,(j,i)=>{
  if(!exact(j,['parent','pivot','axis'])||!Number.isInteger(j.parent)||(i===0?j.parent!==-1:j.parent<0||j.parent>=i)||!['x','y','z'].includes(j.axis)||!Array.isArray(j.pivot)||j.pivot.length!==3||!Array.from(j.pivot).every(v=>finite(v,-1,1)))throw Error('骨骼父节点、枢轴或旋转轴无效');
  return {parent:j.parent,pivot:j.pivot.slice(),axis:j.axis};
 });
 const weights=Array.from(raw.weights,w=>{
  if(!Array.isArray(w)||w.length!==3||![w[0],w[1]].every(i=>Number.isInteger(i)&&i>=0&&i<joints.length)||!finite(w[2],0,1))throw Error('顶点双骨骼权重无效');
  return w.slice();
 });
 if(!raw.clips||typeof raw.clips!=='object'||Array.isArray(raw.clips)||!Object.hasOwn(raw.clips,'idle')||Object.keys(raw.clips).some(k=>!['idle','walk','jump'].includes(k)))throw Error('需要idle动作，可选walk和jump');
 const clips={};
 for(const [name,c] of Object.entries(raw.clips)){
  if(!exact(c,['duration','frames'])||!Number.isInteger(c.duration)||c.duration<1||c.duration>600||!Array.isArray(c.frames)||c.frames.length<2||c.frames.length>24)throw Error('动作时长或关键帧数量无效');
  let last=-1;
  const frames=Array.from(c.frames,f=>{
   if(!exact(f,['tick','angles'])||!Number.isInteger(f.tick)||f.tick<=last||f.tick>c.duration||!Array.isArray(f.angles)||f.angles.length!==joints.length||!Array.from(f.angles).every(a=>finite(a,-180,180)))throw Error('关键帧时间或角度无效');
   last=f.tick;return {tick:f.tick,angles:f.angles.slice()};
  });
  if(frames[0].tick!==0||last!==c.duration||frames[0].angles.some((v,i)=>v!==frames.at(-1).angles[i]))throw Error('循环动作须有首尾一致的完整关键帧');
  clips[name]={duration:c.duration,frames};
 }
 return {version:1,joints,weights,clips};
}
export function rigAngles(rig,state){
 const kind=state.grounded===false?'jump':state.moving?'walk':'idle',clip=rig.clips[kind]??rig.clips.idle;
 const clock=Number.isSafeInteger(state.ticks)&&state.ticks>=0?state.ticks:(Number.isSafeInteger(state.moves)&&state.moves>=0?state.moves*8:0);
 const t=clock%clip.duration;let i=1;while(i<clip.frames.length-1&&clip.frames[i].tick<t)i++;
 const a=clip.frames[i-1],b=clip.frames[i],f=(t-a.tick)/(b.tick-a.tick);
 return a.angles.map((v,k)=>v+(b.angles[k]-v)*f);
}
export function deformPlayerMesh(mesh,rig,state){
 const angles=rigAngles(rig,state),joints=rig.joints;
 function transform(point,id,normal){
  let p=point.slice();
  while(id>=0){
   const j=joints[id],r=angles[id]*Math.PI/180,c=Math.cos(r),s=Math.sin(r),q=normal?p:p.map((v,k)=>v-j.pivot[k]);
   const [x,y,z]=q,v=j.axis==='x'?[x,c*y-s*z,s*y+c*z]:j.axis==='y'?[c*x+s*z,y,-s*x+c*z]:[c*x-s*y,s*x+c*y,z];
   p=normal?v:v.map((a,k)=>a+j.pivot[k]);id=j.parent;
  }
  return p;
 }
 const positions=[],normals=[];
 for(let i=0;i<mesh.positions.length/3;i++){
  const [a,b,w]=rig.weights[i],blend=(p,normal)=>{const u=transform(p,a,normal),v=transform(p,b,normal);return u.map((x,k)=>x*w+v[k]*(1-w))};
  positions.push(...blend(mesh.positions.slice(i*3,i*3+3),false));
  if(mesh.normals){const original=mesh.normals.slice(i*3,i*3+3),v=blend(original,true),n=Math.hypot(...v);normals.push(...(n>1e-9?v.map(q=>q/n):original))}
 }
 return {...mesh,positions,...(mesh.normals?{normals}:{})};
}
