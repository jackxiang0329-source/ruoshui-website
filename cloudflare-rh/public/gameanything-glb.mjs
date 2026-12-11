import {validateTexture,pngTextureDimensions,prepareLocalTexture} from './gameanything-texture.mjs';
// Deliberately restricted glTF 2.0 binary subset: one static mesh, identity node,
// one triangle primitive, embedded BIN, POSITION, optional NORMAL/COLOR_0 and opaque base color.
function parseGLBData(buffer,allowImage=false,skinMode=false){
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
 allow(j,['asset','scene','scenes','nodes','meshes','buffers','bufferViews','accessors','materials','images','textures','samplers',...(skinMode?['skins','animations']:[])]);
 allow(j.asset,['version','generator','copyright','minVersion']);if(j.asset.version!=='2.0'||(j.asset.minVersion!==undefined&&j.asset.minVersion!=='2.0'))throw Error('仅支持glTF 2.0');
 for(const k of ['scenes','meshes','buffers'])if(!Array.isArray(j[k])||j[k].length!==1)throw Error('仅支持单一场景、节点、网格和缓冲区');
 if(j.scene!==undefined&&j.scene!==0)throw Error('场景索引无效');
 allow(j.scenes[0],['name','nodes']);
 if(!Array.isArray(j.nodes)||j.nodes.length<1||j.nodes.length>(skinMode?9:1))throw Error('节点数量无效');
 if(!skinMode){
  if(!Array.isArray(j.scenes[0].nodes)||j.scenes[0].nodes.length!==1||j.scenes[0].nodes[0]!==0)throw Error('场景节点无效');
  allow(j.nodes[0],['name','mesh']);if(j.nodes[0].mesh!==0)throw Error('只支持无变换静态网格节点');
 }
 allow(j.meshes[0],['name','primitives']);if(!Array.isArray(j.meshes[0].primitives)||j.meshes[0].primitives.length!==1)throw Error('只支持单一图元');
 const p=j.meshes[0].primitives[0];allow(p,['attributes','indices','mode','material']);allow(p.attributes,['POSITION','NORMAL','COLOR_0','TEXCOORD_0',...(skinMode?['JOINTS_0','WEIGHTS_0']:[])]);
 if(p.mode!==undefined&&p.mode!==4)throw Error('仅支持三角形');
 allow(j.buffers[0],['byteLength','name']);const n=j.buffers[0].byteLength;
 if(!integer(n,1,bl)||bl-n>3)throw Error('BIN长度不符');
 if(!Array.isArray(j.bufferViews)||j.bufferViews.length<1||j.bufferViews.length>(skinMode?64:8)||!Array.isArray(j.accessors)||j.accessors.length<1||j.accessors.length>(skinMode?64:8))throw Error('访问器规模超限');
 for(const v of j.bufferViews){allow(v,['buffer','byteOffset','byteLength','byteStride','target','name']);const off=v.byteOffset??0;if(v.buffer!==0||!integer(off,0,n)||!integer(v.byteLength,1,n-off)||off%4)throw Error('缓冲视图越界');if(v.byteStride!==undefined&&!integer(v.byteStride,4,252))throw Error('步长无效')}
 function accessor(index,kind){
  if(!integer(index,0,j.accessors.length-1))throw Error('访问器索引无效');const a=j.accessors[index];allow(a,['bufferView','byteOffset','componentType','count','type','min','max','name','normalized']);
  const ct=a.componentType,idx=kind==='index',col=kind==='color',uv=kind==='uv',joint=kind==='joint',weight=kind==='weight',time=kind==='time',rotation=kind==='rotation',matrix=kind==='matrix',components=idx||time?1:matrix?16:joint||weight||rotation?4:uv?2:col&&a.type==='VEC4'?4:3;
  const bytes=ct===5126||ct===5125?4:ct===5123?2:ct===5121?1:0;
  if(!integer(a.bufferView,0,j.bufferViews.length-1)||!bytes)throw Error('访问器无效');
  if(idx?(a.type!=='SCALAR'||![5121,5123,5125].includes(ct)):col?(!['VEC3','VEC4'].includes(a.type)||![5126,5121,5123].includes(ct)):uv?(a.type!=='VEC2'||![5126,5121,5123].includes(ct)):joint?(a.type!=='VEC4'||![5121,5123].includes(ct)):weight?(a.type!=='VEC4'||![5126,5121,5123].includes(ct)):time?(a.type!=='SCALAR'||ct!==5126):rotation?(a.type!=='VEC4'||ct!==5126):matrix?(a.type!=='MAT4'||ct!==5126):(a.type!=='VEC3'||ct!==5126))throw Error('访问器类型不支持');
  const normalized=(col||uv||weight)&&ct!==5126;
  if(normalized?a.normalized!==true:a.normalized!==undefined&&a.normalized!==false)throw Error('访问器归一化无效');
  if(!integer(a.count,time||rotation?2:matrix?1:3,idx?30000:time||rotation?24:matrix?8:10000))throw Error('顶点或索引超限');
  const v=j.bufferViews[a.bufferView],off=v.byteOffset??0,ao=a.byteOffset??0,width=bytes*components,stride=v.byteStride??width;
  if(!integer(ao,0,v.byteLength)||ao%bytes||stride<width||stride%bytes||ao+(a.count-1)*stride+width>v.byteLength||(idx&&v.byteStride!==undefined)||(!idx&&(off+ao)%4)||(!idx&&stride%4))throw Error('访问器越界或步长无效');
  const out=[];
  for(let i=0;i<a.count;i++)for(let k=0;k<components;k++){
   const at=start+off+ao+i*stride+k*bytes;
   let q=ct===5126?d.getFloat32(at,true):bytes===1?d.getUint8(at):bytes===2?d.getUint16(at,true):d.getUint32(at,true);
   if(normalized)q/=bytes===1?255:65535;
   if(!Number.isFinite(q)||(!idx&&Math.abs(q)>1e6)||(idx&&q===(bytes===1?255:bytes===2?65535:4294967295)))throw Error('访问器数值无效');
   if(col&&(q<0||q>1||(k===3&&q!==1)))throw Error('仅支持不透明顶点颜色');
   if(weight&&(q<0||q>1))throw Error('蒙皮权重越界');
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
 const asset=validateStaticAsset({version:1,positions,indices,...extra});
 if(!skinMode)return {asset,png};
 if(count>300||indices.length>900)throw Error('蒙皮模型最多300顶点及300三角面');
 const jointIndices=accessor(p.attributes.JOINTS_0,'joint'),weights=accessor(p.attributes.WEIGHTS_0,'weight');
 if(jointIndices.length!==count*4||weights.length!==count*4)throw Error('蒙皮属性长度不符');
 if(!Array.isArray(j.skins)||j.skins.length!==1||!Array.isArray(j.animations)||j.animations.length<1||j.animations.length>3)throw Error('需要单一蒙皮及1—3个循环动作');
 const skin=j.skins[0];allow(skin,['name','joints','skeleton','inverseBindMatrices']);
 if(!Array.isArray(skin.joints)||skin.joints.length<1||skin.joints.length>8||j.nodes.length!==skin.joints.length+1||new Set(skin.joints).size!==skin.joints.length||skin.joints.some(i=>!integer(i,0,j.nodes.length-1)))throw Error('关节索引无效');
 const meshNode=j.nodes.findIndex((_,i)=>!skin.joints.includes(i));
 allow(j.nodes[meshNode],['name','mesh','skin']);if(j.nodes[meshNode].mesh!==0||j.nodes[meshNode].skin!==0)throw Error('需要无变换的蒙皮网格节点');
 const parents=Array(skin.joints.length).fill(-1),translations=[];
 for(const [i,node] of skin.joints.entries()){
  const v=j.nodes[node];allow(v,['name','translation','children']);
  const t=v.translation??[0,0,0];if(!Array.isArray(t)||t.length!==3||!t.every(q=>typeof q==='number'&&Number.isFinite(q)&&Math.abs(q)<=1e6))throw Error('关节平移无效');
  translations.push(t.slice());
  if(v.children!==undefined){
   if(!Array.isArray(v.children)||v.children.length>8||new Set(v.children).size!==v.children.length)throw Error('关节子节点无效');
   for(const c of v.children){const k=skin.joints.indexOf(c);if(k<=i||parents[k]!==-1)throw Error('关节须父先子后且不可重复');parents[k]=i}
  }
 }
 if(parents.slice(1).some(i=>i<0)||skin.skeleton!==undefined&&skin.skeleton!==skin.joints[0]||!Array.isArray(j.scenes[0].nodes)||j.scenes[0].nodes.length!==2||!j.scenes[0].nodes.includes(meshNode)||!j.scenes[0].nodes.includes(skin.joints[0]))throw Error('仅支持单根关节树与独立网格');
 const pivots=translations.map(t=>t.slice());
 for(let i=1;i<pivots.length;i++)pivots[i]=pivots[i].map((v,k)=>v+pivots[parents[i]][k]);
 const ibm=skin.inverseBindMatrices===undefined?null:accessor(skin.inverseBindMatrices,'matrix');
 if(ibm&&ibm.length!==pivots.length*16)throw Error('逆绑定矩阵数量无效');
 for(let i=0;i<pivots.length;i++){
  const expected=[1,0,0,0,0,1,0,0,0,0,1,0,...pivots[i].map(v=>-v),1];
  if(ibm?expected.some((v,k)=>Math.abs(ibm[i*16+k]-v)>1e-5):pivots[i].some(v=>v!==0))throw Error('只支持纯平移绑定姿态及匹配逆绑定矩阵');
 }
 const clips={};
 for(const anim of j.animations){
  allow(anim,['name','channels','samplers']);if(!['idle','walk','jump'].includes(anim.name)||Object.hasOwn(clips,anim.name)||!Array.isArray(anim.channels)||!anim.channels.length||anim.channels.length>pivots.length||!Array.isArray(anim.samplers)||anim.samplers.length!==anim.channels.length)throw Error('动作须命名idle/walk/jump且每关节至多一条旋转通道');
  let times=null;const tracks=new Map(),used=new Set();
  for(const c of anim.channels){
   allow(c,['sampler','target']);allow(c.target,['node','path']);const k=skin.joints.indexOf(c.target.node);
   if(k<0||c.target.path!=='rotation'||tracks.has(k)||!integer(c.sampler,0,anim.samplers.length-1)||used.has(c.sampler))throw Error('只支持单一关节LINEAR旋转通道');
   used.add(c.sampler);const a=anim.samplers[c.sampler];allow(a,['input','output','interpolation']);if(a.interpolation!==undefined&&a.interpolation!=='LINEAR')throw Error('只支持LINEAR旋转动画');
   const t=accessor(a.input,'time').map(v=>{const n=Math.round(v*60);if(Math.abs(v*60-n)>1e-4||n<0||n>600)throw Error('关键帧必须对齐60Hz时钟');return n});
   if(t[0]!==0||t.some((v,i)=>i>0&&v<=t[i-1])||times&&(t.length!==times.length||t.some((v,i)=>v!==times[i])))throw Error('各关节须共用递增关键帧时间');
   times=t;const q=accessor(a.output,'rotation');if(q.length!==t.length*4)throw Error('旋转关键帧长度不符');tracks.set(k,q);
  }
  clips[anim.name]={duration:times.at(-1),frames:times.map((tick,i)=>({tick,rotations:pivots.map((_,k)=>tracks.has(k)?tracks.get(k).slice(i*4,i*4+4):[0,0,0,1])}))};
 }
 const pairs=[];
 for(let i=0;i<count;i++){const ids=jointIndices.slice(i*4,i*4+4),w=weights.slice(i*4,i*4+4);
  if(ids.some(id=>id>=pivots.length)||Math.abs(w.reduce((a,b)=>a+b,0)-1)>1e-5)throw Error('关节索引或权重和无效');
  const positive=w.map((v,k)=>[ids[k],v]).filter(a=>a[1]>0);if(positive.length<1||positive.length>2)throw Error('每顶点只支持1—2个非零骨骼权重');
  pairs.push([positive[0][0],positive[1]?.[0]??positive[0][0],positive[0][1]/positive.reduce((a,b)=>a+b[1],0)]);
 }
 return {asset,png,skin:{parents,pivots,weights:pairs,clips}};
}
export function parseStaticGLB(buffer){return parseGLBData(buffer).asset}
export async function importTexturedGLB(buffer,decode=async png=>prepareLocalTexture(new Blob([png],{type:'image/png'}))){
 const {asset,png}=parseGLBData(buffer,true);
 if(!png)return asset;
 return validateStaticAsset({...asset,texture:validateTexture(await decode(png))});

}
export async function importGLBSkinData(buffer,decode=async png=>prepareLocalTexture(new Blob([png],{type:'image/png'}))){
 const {asset,png,skin}=parseGLBData(buffer,true,true);
 return {asset:png?validateStaticAsset({...asset,texture:validateTexture(await decode(png))}):asset,skin};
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
