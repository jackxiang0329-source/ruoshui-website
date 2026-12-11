import {validateStaticAsset,modelVertexTexture} from './gameanything-glb.mjs';
// Small, portable decorative meshes. Full-size assets remain in the asset library.
// Optional solid flag reserves the whole cell; absent means legacy pass-through.
export function validateSceneModels(raw,layers){
 if(!Array.isArray(raw)||raw.length>3)throw Error('场景最多3个装饰模型');
 let total=0;const cells=new Set();
 return raw.map(v=>{
  const keys=['mesh','x','y','z','angle','scale','color'];
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)&&k!=='solid')||!keys.every(k=>Object.hasOwn(v,k)))throw Error('装饰模型字段无效');
  if(Object.hasOwn(v,'solid')&&typeof v.solid!=='boolean')throw Error('模型碰撞开关必须为布尔值');
  const {x,y,z,angle,scale,color}=v,key=z+':'+y+':'+x;
  if(![x,y,z].every(Number.isInteger)||layers[z]?.[y]?.[x]!=='.'||cells.has(key))throw Error('装饰模型须置于不同空地格');
  if(!Number.isInteger(angle)||angle<0||angle>=360||!Number.isFinite(scale)||scale<.15||scale>.85||typeof color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(color))throw Error('装饰模型变换或颜色无效');
  const mesh=validateStaticAsset(v.mesh);
  if(mesh.positions.length>900||mesh.indices.length>900)throw Error('单个场景模型最多300顶点及300三角面');
  // Quantize normalized geometry, to avoid oversized JSON while retaining shape.
  const normalized=normalizeSceneMesh(mesh);
  total+=normalized.indices.length/3;if(total>600)throw Error('场景装饰模型合计最多600三角面');
  cells.add(key);return {mesh:normalized,x,y,z,angle,scale,color:color.toLowerCase(),...(Object.hasOwn(v,'solid')?{solid:v.solid}:{})};
 });
}
export function normalizeSceneMesh(mesh){
 const p=mesh.positions,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i++){const k=i%3;lo[k]=Math.min(lo[k],p[i]);hi[k]=Math.max(hi[k],p[i])}
 const span=Math.max(...hi.map((v,i)=>v-lo[i]));
 if(!Number.isFinite(span)||span<=0)throw Error('模型尺寸无效');
 // Anchor on ground, horizontal center at origin; horizontal radius bounded by 1/2.
 const center=[(hi[0]+lo[0])/2,lo[1],(hi[2]+lo[2])/2];
 const div=Math.max(span,Math.hypot(hi[0]-lo[0],hi[2]-lo[2]));
 const positions=p.map((v,i)=>Math.round((v-center[i%3])/div*10000)/10000);
 // Normalized meshes must be stable on repeat validation; use a canonical fixed-point representation.
 // Preserve already normalized geometry only if its bounds satisfy the same envelope.
 const canonical=lo[1]===0&&Math.abs(lo[0]+hi[0])<=.0001&&Math.abs(lo[2]+hi[2])<=.0001&&Math.max(span,Math.hypot(hi[0]-lo[0],hi[2]-lo[2]))<=1.0002&&p.every(v=>Math.abs(v*10000-Math.round(v*10000))<1e-7);
 return validateStaticAsset({...mesh,positions:canonical?p.slice():positions});
}
export function sceneModelVertices(world,state,uvOut){
 const out=[];
 for(const model of world.models??[]){
  if(model.z>state.pos.z)continue;
  const a=model.angle*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),p=model.mesh.positions,points=[];
  const color=[1,3,5].map(i=>parseInt(model.color.slice(i,i+2),16)/255);
  for(let i=0;i<p.length;i+=3)points.push([model.x+.5+model.scale*(p[i]*ca+p[i+2]*sa),model.z*1.6+.09+p[i+1]*model.scale,model.y+.5+model.scale*(-p[i]*sa+p[i+2]*ca)]);
  const idx=model.mesh.indices;
  for(let i=0;i<idx.length;i+=3){
   const q=idx.slice(i,i+3).map(k=>points[k]),u=q[1].map((v,k)=>v-q[0][k]),v=q[2].map((v,k)=>v-q[0][k]);
   const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
   if(l>1e-12)for(let k=0;k<3;k++){
    const id=idx[i+k],source=model.mesh.normals?.slice(id*3,id*3+3),normal=source?[source[0]*ca+source[2]*sa,source[1],-source[0]*sa+source[2]*ca]:n,ln=Math.hypot(...normal);
    const tex=uvOut?[1,1,1]:modelVertexTexture(model.mesh,id),tint=color.map((v,j)=>v*(model.mesh.baseColor?.[j]??1)*(model.mesh.colors?.[id*3+j]??1)*tex[j]);
    out.push(...q[k],...normal.map(v=>v/ln),...tint);
    if(uvOut)uvOut.push(...(model.mesh.uv?.slice(id*2,id*2+2)??[0,0]));
   }
  }
 }
 return out;
}
