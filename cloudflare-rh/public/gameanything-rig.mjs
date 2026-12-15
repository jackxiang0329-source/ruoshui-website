// Portable local rig format, deliberately not glTF skins/animations.
// Pivots use the normalized player mesh coordinate system. Two influences per vertex.
export function validatePlayerRig(raw,count){
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!exact(raw,['version','joints','weights','clips'])||![1,2].includes(raw.version)||!Number.isInteger(count)||count<3||count>300||!Array.isArray(raw.joints)||raw.joints.length<1||raw.joints.length>8||!Array.isArray(raw.weights)||raw.weights.length!==count)throw Error('骨骼结构或规模无效');
 const quaternion=raw.version===2;
 const joints=Array.from(raw.joints,(j,i)=>{
  if(!exact(j,quaternion?['parent','pivot']:['parent','pivot','axis'])||!Number.isInteger(j.parent)||(i===0?j.parent!==-1:j.parent<0||j.parent>=i)||(!quaternion&&!['x','y','z'].includes(j.axis))||!Array.isArray(j.pivot)||j.pivot.length!==3||!Array.from(j.pivot).every(v=>finite(v,-1,1)))throw Error('骨骼父节点、枢轴或旋转轴无效');
  return {parent:j.parent,pivot:j.pivot.slice(),...(!quaternion?{axis:j.axis}:{})};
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
   if(!exact(f,quaternion?['tick','rotations']:['tick','angles'])||!Number.isInteger(f.tick)||f.tick<=last||f.tick>c.duration||(!quaternion&&(!Array.isArray(f.angles)||f.angles.length!==joints.length||!Array.from(f.angles).every(a=>finite(a,-180,180)))))throw Error('关键帧时间或角度无效');
   last=f.tick;
   if(!quaternion)return {tick:f.tick,angles:f.angles.slice()};
   if(!Array.isArray(f.rotations)||f.rotations.length!==joints.length)throw Error('四元数数量无效');
   return {tick:f.tick,rotations:Array.from(f.rotations,q=>{
    if(!Array.isArray(q)||q.length!==4||!Array.from(q).every(v=>finite(v,-1,1))||Math.abs(Math.hypot(...q)-1)>1e-5)throw Error('需要单位四元数[x,y,z,w]');
    return q.slice();
   })};
  });
  if(frames[0].tick!==0||last!==c.duration||(quaternion?frames[0].rotations.some((q,i)=>Math.abs(Math.abs(q.reduce((a,v,k)=>a+v*frames.at(-1).rotations[i][k],0))-1)>3e-5):frames[0].angles.some((v,i)=>v!==frames.at(-1).angles[i])))throw Error('循环动作须有首尾一致的完整关键帧');
  clips[name]={duration:c.duration,frames};
 }
 return {version:raw.version,joints,weights,clips};
}
export function rigAngles(rig,state){
 const kind=state.grounded===false?'jump':state.moving?'walk':'idle',clip=rig.clips[kind]??rig.clips.idle;
 const clock=Number.isSafeInteger(state.ticks)&&state.ticks>=0?state.ticks:(Number.isSafeInteger(state.moves)&&state.moves>=0?state.moves*8:0);
 const t=clock%clip.duration;let i=1;while(i<clip.frames.length-1&&clip.frames[i].tick<t)i++;
 const a=clip.frames[i-1],b=clip.frames[i],f=(t-a.tick)/(b.tick-a.tick);
 return a.angles.map((v,k)=>v+(b.angles[k]-v)*f);
}
// glTF-order unit quaternions. Shortest-arc interpolation; normalize even near-parallel inputs.
export function rigSlerp(a,b,t){
 const unit=q=>{const n=Math.hypot(...q);return q.map(v=>v/n)};
 a=unit(a);b=unit(b);let dot=a.reduce((sum,v,i)=>sum+v*b[i],0);
 if(dot<0){b=b.map(v=>-v);dot=-dot}
 dot=Math.min(1,Math.max(0,dot));
 if(dot>.9995)return unit(a.map((v,i)=>v+(b[i]-v)*t));
 const theta=Math.acos(dot),s=Math.sin(theta);
 return unit(a.map((v,i)=>(v*Math.sin((1-t)*theta)+b[i]*Math.sin(t*theta))/s));
}
export function rigRotate(q,p){
 const [x,y,z,w]=q,[a,b,c]=p,tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);
 return [a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx];
}
export function rigClipKind(rig,state){
 const kind=state.grounded===false?'jump':state.moving?'walk':'idle';
 return rig.clips[kind]?kind:'idle';
}
export function rigRotations(rig,state,kind=rigClipKind(rig,state),clock){
 const tick=clock??(Number.isSafeInteger(state.ticks)&&state.ticks>=0?state.ticks:(Number.isSafeInteger(state.moves)&&state.moves>=0?state.moves*8:0));
 const clip=rig.clips[kind],t=tick%clip.duration;let i=1;
 while(i<clip.frames.length-1&&clip.frames[i].tick<t)i++;
 const a=clip.frames[i-1],b=clip.frames[i],f=(t-a.tick)/(b.tick-a.tick);
 if(rig.version===2)return a.rotations.map((q,k)=>rigSlerp(q,b.rotations[k],f));
 return a.angles.map((v,k)=>{const r=(v+(b.angles[k]-v)*f)*Math.PI/360,q=[0,0,0,Math.cos(r)];q['xyz'.indexOf(rig.joints[k].axis)]=Math.sin(r);return q});
}
// Pure transition state. The last rendered pose becomes the source of a new transition,
// including interruptions. Uses the fixed simulation tick, never wall-clock time.
export function advanceRigPose(rig,state,previous){
 const tick=Number.isSafeInteger(state.ticks)&&state.ticks>=0?state.ticks:0,kind=rigClipKind(rig,state);
 if(!previous||tick<previous.tick)return {tick,kind,start:tick,from:null,rotations:rigRotations(rig,state,kind,0)};
 const changed=kind!==previous.kind,start=changed?tick:previous.start,from=changed?previous.rotations:previous.from;
 const elapsed=tick-start,target=rigRotations(rig,state,kind,elapsed),f=Math.min(1,elapsed/9),smooth=f*f*(3-2*f);
 return {tick,kind,start,from:f<1?from:null,rotations:from?target.map((q,i)=>rigSlerp(from[i],q,smooth)):target};
}
// Per-pose affine palette, row-major 3x4. Compose parent before child once,
// rather than traversing the hierarchy separately for every position and normal.
export function rigPalette(rig,state){
 const rotations=state.rigPose?.rotations??rigRotations(rig,state),palette=[];
 for(let i=0;i<rig.joints.length;i++){
  const j=rig.joints[i],q=rotations[i],x=rigRotate(q,[1,0,0]),y=rigRotate(q,[0,1,0]),z=rigRotate(q,[0,0,1]),p=j.pivot,r=rigRotate(q,p);
  const m=[x[0],y[0],z[0],p[0]-r[0],x[1],y[1],z[1],p[1]-r[1],x[2],y[2],z[2],p[2]-r[2]];
  if(j.parent<0){palette.push(m);continue}
  const a=palette[j.parent],out=[];
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
   const k=row*4;out.push(a[k]*m[col]+a[k+1]*m[4+col]+a[k+2]*m[8+col]+(col===3?a[k+3]:0));
  }
  palette.push(out);
 }
 return palette;
}
export function deformPlayerMesh(mesh,rig,state){
 const palette=rigPalette(rig,state),positions=new Array(mesh.positions.length),normals=mesh.normals?new Array(mesh.normals.length):null;
 function blend(source,target,i,a,b,w,normal){
  const x=source[i],y=source[i+1],z=source[i+2],other=1-w;
  for(let row=0;row<3;row++){
   const k=row*4,u=a[k]*x+a[k+1]*y+a[k+2]*z+(normal?0:a[k+3]);
   target[i+row]=w===1||a===b?u:w*u+other*(b[k]*x+b[k+1]*y+b[k+2]*z+(normal?0:b[k+3]));
  }
  if(normal){const len=Math.hypot(target[i],target[i+1],target[i+2]);for(let k=0;k<3;k++)target[i+k]=len>1e-9?target[i+k]/len:source[i+k]}
 }
 for(let i=0;i<mesh.positions.length;i+=3){
  const [a,b,w]=rig.weights[i/3];blend(mesh.positions,positions,i,palette[a],palette[b],w,false);
  if(normals)blend(mesh.normals,normals,i,palette[a],palette[b],w,true);
 }
 return {...mesh,positions,...(normals?{normals}:{})};
}
