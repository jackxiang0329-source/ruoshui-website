import {validateTexture,pngTextureDimensions,prepareLocalTexture} from './gameanything-texture.mjs';
// Deliberately restricted glTF 2.0 binary subset: one static mesh, identity node,
// one triangle primitive, embedded BIN, POSITION, optional NORMAL/COLOR_0 and opaque base color.
function parseGLBData(buffer,allowImage=false){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<28||buffer.byteLength>2*1024*1024)throw Error('GLB文件容量无效');
 const d=new DataView(buffer),u=o=>d.getUint32(o,true),size=buffer.byteLength;
 if(u(0)!==0x46546c67||u(4)!==2||u(8)!==size)throw Error('GLB 2.0文件头无效');
 const jl=u(12),b=20+jl;
 if(jl<2||jl>128*1024||jl%4||u(16)!==0x4e4f534a||b+8>size)throw Error('JSON块无效');
 const bl=u(b),start=b+8;
 if(!bl||bl%4||u(b+4)!==0x004e4942||start+bl!==size)throw Error('只允许单个内嵌BIN块');
 let j;try{j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,20,jl)))}catch{throw Error('GLB JSON无效')}
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const allow=(v,keys)=>{if(!object(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error('含不支持的GLB字段')};
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 allow(j,['asset','scene','scenes','nodes','meshes','buffers','bufferViews','accessors','materials','images','textures','samplers']);
 allow(j.asset,['version','generator','copyright','minVersion']);if(j.asset.version!=='2.0'||(j.asset.minVersion!==undefined&&j.asset.minVersion!=='2.0'))throw Error('仅支持glTF 2.0');
 for(const k of ['scenes','nodes','meshes','buffers'])if(!Array.isArray(j[k])||j[k].length!==1)throw Error('仅支持单一场景、节点、网格和缓冲区');
 if(j.scene!==undefined&&j.scene!==0)throw Error('场景索引无效');
 allow(j.scenes[0],['name','nodes']);if(!Array.isArray(j.scenes[0].nodes)||j.scenes[0].nodes.length!==1||j.scenes[0].nodes[0]!==0)throw Error('场景节点无效');
 allow(j.nodes[0],['name','mesh']);if(j.nodes[0].mesh!==0)throw Error('只支持无变换静态网格节点');
 allow(j.meshes[0],['name','primitives']);if(!Array.isArray(j.meshes[0].primitives)||j.meshes[0].primitives.length!==1)throw Error('只支持单一图元');
 const p=j.meshes[0].primitives[0];allow(p,['attributes','indices','mode','material']);allow(p.attributes,['POSITION','NORMAL','COLOR_0','TEXCOORD_0']);
 if(p.mode!==undefined&&p.mode!==4)throw Error('仅支持三角形');
 allow(j.buffers[0],['byteLength','name']);const n=j.buffers[0].byteLength;
 if(!integer(n,1,bl)||bl-n>3)throw Error('BIN长度不符');
 if(!Array.isArray(j.bufferViews)||j.bufferViews.length<1||j.bufferViews.length>8||!Array.isArray(j.accessors)||j.accessors.length<1||j.accessors.length>8)throw Error('访问器规模超限');
 for(const v of j.bufferViews){allow(v,['buffer','byteOffset','byteLength','byteStride','target','name']);const off=v.byteOffset??0;if(v.buffer!==0||!integer(off,0,n)||!integer(v.byteLength,1,n-off)||off%4)throw Error('缓冲视图越界');if(v.byteStride!==undefined&&!integer(v.byteStride,4,252))throw Error('步长无效')}
 function accessor(index,kind){
  if(!integer(index,0,j.accessors.length-1))throw Error('访问器索引无效');const a=j.accessors[index];allow(a,['bufferView','byteOffset','componentType','count','type','min','max','name','normalized']);
  const ct=a.componentType,idx=kind==='index',col=kind==='color',uv=kind==='uv',components=idx?1:uv?2:col&&a.type==='VEC4'?4:3;
  const bytes=ct===5126||ct===5125?4:ct===5123?2:ct===5121?1:0;
  if(!integer(a.bufferView,0,j.bufferViews.length-1)||!bytes)throw Error('访问器无效');
  if(idx?(a.type!=='SCALAR'||![5121,5123,5125].includes(ct)):col?(!['VEC3','VEC4'].includes(a.type)||![5126,5121,5123].includes(ct)):uv?(a.type!=='VEC2'||![5126,5121,5123].includes(ct)):(a.type!=='VEC3'||ct!==5126))throw Error('访问器类型不支持');
  const normalized=(col||uv)&&ct!==5126;
  if(normalized?a.normalized!==true:a.normalized!==undefined&&a.normalized!==false)throw Error('访问器归一化无效');
  if(!integer(a.count,3,idx?30000:10000))throw Error('顶点或索引超限');
  const v=j.bufferViews[a.bufferView],off=v.byteOffset??0,ao=a.byteOffset??0,width=bytes*components,stride=v.byteStride??width;
  if(!integer(ao,0,v.byteLength)||ao%bytes||stride<width||stride%bytes||ao+(a.count-1)*stride+width>v.byteLength||(idx&&v.byteStride!==undefined)||(!idx&&(off+ao)%4)||(!idx&&stride%4))throw Error('访问器越界或步长无效');
  const out=[];
  for(let i=0;i<a.count;i++)for(let k=0;k<components;k++){
   const at=start+off+ao+i*stride+k*bytes;
   let q=ct===5126?d.getFloat32(at,true):bytes===1?d.getUint8(at):bytes===2?d.getUint16(at,true):d.getUint32(at,true);
   if(normalized)q/=bytes===1?255:65535;
   if(!Number.isFinite(q)||(!idx&&Math.abs(q)>1e6)||(idx&&q===(bytes===1?255:bytes===2?65535:4294967295)))throw Error('访问器数值无效');
   if(col&&(q<0||q>1||(k===3&&q!==1)))throw Error('仅支持不透明顶点颜色');
   if(uv&&(q<0||q>1))throw Error('本工具仅支持0—1范围UV');
   if(!col||k<3)out.push(q);
  }
  return out;
 }
 const positions=accessor(p.attributes.POSITION,'position'),count=positions.length/3;
 const indices=p.indices===undefined?Array.from({length:count},(_,i)=>i):accessor(p.indices,'index');
 if(indices.length%3||indices.length>30000||indices.some(i=>i>=count))throw Error('三角索引无效');
 const extra={};let png=null;
 if(Object.hasOwn(p.attributes,'TEXCOORD_0'))extra.uv=accessor(p.attributes.TEXCOORD_0,'uv');
 if(Object.hasOwn(p.attributes,'NORMAL'))extra.normals=accessor(p.attributes.NORMAL,'normal');
 if(Object.hasOwn(p.attributes,'COLOR_0'))extra.colors=accessor(p.attributes.COLOR_0,'color');
 if(j.materials!==undefined){
  if(!Array.isArray(j.materials)||j.materials.length!==1||p.material!==0)throw Error('仅支持单一不透明基础材质');
  const m=j.materials[0];allow(m,['name','pbrMetallicRoughness','alphaMode','doubleSided']);
  if(m.alphaMode!==undefined&&m.alphaMode!=='OPAQUE'||m.doubleSided!==undefined&&typeof m.doubleSided!=='boolean')throw Error('不支持透明材质');
  const pbr=Object.hasOwn(m,'pbrMetallicRoughness')?m.pbrMetallicRoughness:{};allow(pbr,['baseColorFactor','metallicFactor','roughnessFactor','baseColorTexture']);
  const color=pbr.baseColorFactor??[1,1,1,1],unit=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
  if(!Array.isArray(color)||color.length!==4||!color.every(unit)||color[3]!==1||['metallicFactor','roughnessFactor'].some(k=>Object.hasOwn(pbr,k)&&!unit(pbr[k])))throw Error('基础材质数值无效');
  extra.baseColor=color.slice(0,3);
  if(Object.hasOwn(pbr,'baseColorTexture')){
   if(!allowImage)throw Error('内嵌贴图须使用异步本地导入');
   const t=pbr.baseColorTexture;allow(t,['index','texCoord']);
   if(t.index!==0||(t.texCoord!==undefined&&t.texCoord!==0)||!extra.uv)throw Error('贴图必须使用TEXCOORD_0');
   if(!Array.isArray(j.textures)||j.textures.length!==1||!Array.isArray(j.images)||j.images.length!==1)throw Error('只支持单个内嵌PNG');
   const tx=j.textures[0],im=j.images[0];allow(tx,['source','sampler','name']);allow(im,['bufferView','mimeType','name']);
   if(tx.source!==0||im.mimeType!=='image/png'||!integer(im.bufferView,0,j.bufferViews.length-1))throw Error('贴图引用无效或非内嵌PNG');
   if(j.samplers!==undefined){
    if(!Array.isArray(j.samplers)||j.samplers.length!==1||tx.sampler!==0)throw Error('采样器无效');
    const sm=j.samplers[0];allow(sm,['magFilter','minFilter','wrapS','wrapT','name']);
    if((sm.magFilter!==undefined&&![9728,9729].includes(sm.magFilter))||(sm.minFilter!==undefined&&![9728,9729,9984,9985,9986,9987].includes(sm.minFilter))||['wrapS','wrapT'].some(k=>sm[k]!==undefined&&![33071,10497].includes(sm[k])))throw Error('不支持的采样参数');
   }else if(tx.sampler!==undefined)throw Error('采样器索引无效');
   const bv=j.bufferViews[im.bufferView];
   if(bv.byteStride!==undefined||bv.target!==undefined||j.accessors.some(a=>a?.bufferView===im.bufferView))throw Error('图片缓冲区不能用作顶点属性');
   png=new Uint8Array(buffer,start+(bv.byteOffset??0),bv.byteLength).slice();pngTextureDimensions(png);
  }
 }else if(p.material!==undefined)throw Error('材质索引无效');
 if(!png&&['images','textures','samplers'].some(k=>Object.hasOwn(j,k)))throw Error('不支持未使用的图片资源');
 return {asset:validateStaticAsset({version:1,positions,indices,...extra}),png};
}
export function parseStaticGLB(buffer){return parseGLBData(buffer).asset}
export async function importTexturedGLB(buffer,decode=async png=>prepareLocalTexture(new Blob([png],{type:'image/png'}))){
 const {asset,png}=parseGLBData(buffer,true);
 if(!png)return asset;
 return validateStaticAsset({...asset,texture:validateTexture(await decode(png))});

}
export function validateStaticAsset(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||Object.keys(raw).some(k=>!['version','positions','indices','normals','colors','baseColor','uv','texture'].includes(k))||!Array.isArray(raw.positions)||!Array.isArray(raw.indices))throw Error('静态资产格式无效');
 const p=raw.positions,i=raw.indices;
 if(p.length<9||p.length>30000||p.length%3||i.length<3||i.length>30000||i.length%3||Array.from(p).some(q=>typeof q!=='number'||!Number.isFinite(q)||Math.abs(q)>1e6)||Array.from(i).some(q=>!Number.isInteger(q)||q<0||q>=p.length/3))throw Error('静态资产数据超限或无效');
 let area=0;for(let t=0;t<i.length;t+=3){const a=i[t]*3,b=i[t+1]*3,c=i[t+2]*3,u=[0,1,2].map(k=>p[b+k]-p[a+k]),v=[0,1,2].map(k=>p[c+k]-p[a+k]);area+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])}
 if(!Number.isFinite(area)||area<=1e-18)throw Error('模型没有有效三角面');
 const out={version:1,positions:p.slice(),indices:i.slice()};
 const unit=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
 for(const key of ['normals','colors','baseColor'])if(Object.hasOwn(raw,key)){
  const arr=raw[key],len=key==='baseColor'?3:p.length;
  if(!Array.isArray(arr)||arr.length!==len||!Array.from(arr).every(key==='normals'?v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1.001:unit))throw Error('模型顶点属性或颜色无效');
  if(key==='normals')for(let k=0;k<arr.length;k+=3)if(Math.abs(Math.hypot(...arr.slice(k,k+3))-1)>.002)throw Error('模型法线须为单位向量');
  out[key]=arr.slice();
 }
 if(Object.hasOwn(raw,'uv')){
  if(!Array.isArray(raw.uv)||raw.uv.length!==p.length/3*2||!Array.from(raw.uv).every(unit))throw Error('UV坐标无效');
  out.uv=raw.uv.slice();
 }
 if(Object.hasOwn(raw,'texture')){
  if(!out.uv)throw Error('模型贴图缺少UV');
  out.texture=validateTexture(raw.texture);
 }
 return out;
}
// Approximate texture by nearest texel at each vertex, then interpolate vertex colors.
// This is not fragment-level UV texture sampling.
export function modelVertexTexture(mesh,id){
 if(!mesh.texture)return [1,1,1];
 const u=mesh.uv[id*2],v=mesh.uv[id*2+1],x=Math.min(31,Math.floor(u*32)),y=Math.min(31,Math.floor(v*32)),off=(y*32+x)*6;
 return [0,2,4].map(k=>parseInt(mesh.texture.slice(off+k,off+k+2),16)/255);
}
// CPU orthographic preview; bounded triangle count, no WebGL requirement.
export function staticAssetProjection(asset,angle,width,height){
 if(!Number.isFinite(angle)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('预览参数无效');
 const p=asset.positions,i=asset.indices,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let k=0;k<p.length;k++){lo[k%3]=Math.min(lo[k%3],p[k]);hi[k%3]=Math.max(hi[k%3],p[k])}
 const span=Math.max(...hi.map((v,k)=>v-lo[k])),center=hi.map((v,k)=>(v+lo[k])/2),scale=Math.min(width,height)*.58/span,ca=Math.cos(angle),sa=Math.sin(angle),points=[];
 for(let k=0;k<p.length;k+=3){const x=(p[k]-center[0])*ca+(p[k+2]-center[2])*sa,z=-(p[k]-center[0])*sa+(p[k+2]-center[2])*ca,y=p[k+1]-center[1];points.push([width/2+x*scale,height/2-(y*.866-z*.5)*scale,y*.5+z*.866])}
 const tris=[];for(let k=0;k<i.length;k+=3){const q=i.slice(k,k+3).map(v=>points[v]);const ids=i.slice(k,k+3),color=asset.colors||asset.baseColor||asset.texture?[0,1,2].map(c=>Math.round(255*(asset.baseColor?.[c]??1)*(ids.reduce((s,id)=>s+(asset.colors?.[id*3+c]??1)*modelVertexTexture(asset,id)[c],0)/3))):null;tris.push({points:q,depth:q.reduce((s,v)=>s+v[2],0)/3,...(color?{color}:{})})}
 return tris.sort((a,b)=>a.depth-b.depth);
}
