import {playerModelVertices} from './gameanything-player-model.mjs';
import {sceneModelVertices} from './gameanything-scene-models.mjs';
import {lanternUniform,effectVertices} from './gameanything-effects.mjs';
import {textureBytes} from './gameanything-texture.mjs';
import {voxelMaterialColors,voxelPatternUniforms} from './gameanything-materials.mjs';
import {appendActorMesh,actorParts} from './gameanything-actor.mjs';
import {voxelKey,voxelCell} from './gameanything-voxel.mjs';
// Column-major OpenGL matrices. Z of the grid becomes vertical Y in the renderer.
export function voxelMatrixMultiply(a,b){
 const out=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
 return out;
}
export function voxelPerspective(fov,aspect,near,far){
 if(![fov,aspect,near,far].every(Number.isFinite)||fov<=0||fov>=Math.PI||aspect<=0||near<=0||far<=near)throw Error('无效透视相机');
 const f=1/Math.tan(fov/2),d=near-far;
 return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/d,-1,0,0,2*far*near/d,0]);
}
export function voxelLookAt(eye,target){
 const norm=a=>{const n=Math.hypot(...a);if(!n||!Number.isFinite(n))throw Error('无效相机方向');return a.map(x=>x/n)};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 const z=norm(eye.map((x,i)=>x-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
export function voxelCamera(world,state,azimuth,aspect){
 if(!Number.isFinite(azimuth))throw Error('无效相机角度');
 const w=world.layers[0][0].length,h=world.layers[0].length,center=[w/2,state.pos.z*1.6+.3,h/2],radius=Math.max(w,h)*1.8+3;
 const eye=[center[0]+Math.cos(azimuth)*radius,center[1]+radius*.85,center[2]+Math.sin(azimuth)*radius];
 return voxelMatrixMultiply(voxelPerspective(Math.PI/4,aspect,.1,100),voxelLookAt(eye,center));
}
export function voxelMesh(world,state,playerVertices,excludeTextured=false){
 const verts=[];
 // Position, normal, RGB. Static primitives, no user-supplied shaders or textures.
 function box(x,y,z,w,h,d,color){
  const p=[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]];
  for(const [ids,n] of [[[0,3,2,1],[0,0,-1]],[[4,5,6,7],[0,0,1]],[[0,4,7,3],[-1,0,0]],[[1,2,6,5],[1,0,0]],[[0,1,5,4],[0,-1,0]],[[3,7,6,2],[0,1,0]]]){
   for(const i of [ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]])verts.push(...p[i],...n,...color);
  }
 }
 const colors=voxelMaterialColors(world.materials);
 for(let z=0;z<=state.pos.z;z++)for(let y=0;y<world.layers[z].length;y++)for(let x=0;x<world.layers[z][y].length;x++){
  const c=world.layers[z][y][x],b=z*1.6;
  box(x,b,y,.98,.08,.98,c==='.'&&voxelCell(world,x,y,z)==='#'?[.72,.27,.16]:colors.floor);
  if(c==='#')box(x+.02,b+.08,y+.02,.94,1.1,.94,colors.wall);
  if(c==='L'){for(const dx of [.28,.64])box(x+dx,b+.08,y+.45,.07,1.52,.07,colors.ladder);for(let k=0;k<6;k++)box(x+.28,b+.15+k*.23,y+.45,.43,.06,.07,colors.ladder)}
  if(c==='G')box(x+.12,b+.09,y+.12,.74,.10,.74,colors.goal);
  if(c==='C'&&!state.coins.includes(voxelKey({x,y,z})))box(x+.36,b+.20,y+.36,.28,.36,.28,colors.coin);

 }
 for(const v of sceneModelVertices(excludeTextured?{...world,models:(world.models??[]).filter(m=>!m.mesh.texture)}:world,state))verts.push(v);
 if(world.playerModel){for(const v of (playerVertices??playerModelVertices(world.playerModel,state)))verts.push(v)}else appendActorMesh(verts,state,world.materials?.actor);
 return new Float32Array(verts);
}
// Preserve the legacy 9-float mesh API for CPU previews. GPU-only UV batches use 11 floats.
export function voxelUVBatches(world,state){
 const batches=[];
 function add(model,player){
  const uv=[],verts=player?playerModelVertices(model,state,uv):sceneModelVertices({models:[model]},state,uv);
  if(!verts.length)return;
  const data=new Float32Array(verts.length/9*11);
  for(let i=0;i<verts.length/9;i++){data.set(verts.slice(i*9,i*9+9),i*11);data.set(uv.slice(i*2,i*2+2),i*11+9)}
  batches.push({texture:model.mesh.texture,data});
 }
 for(const m of world.models??[])if(m.mesh.texture&&m.z<=state.pos.z)add(m,false);
 if(world.playerModel?.mesh.texture)add(world.playerModel,true);
 return batches;
}
export function createVoxelGL(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true});
 if(!gl)throw Error('WebGL 不可用');
 let program=null,buffer=null,texture=null,textureKey=null,vs=null,fs=null,disposed=false;const modelTextures=new Map();
 function dispose(){if(disposed)return;disposed=true;for(const t of modelTextures.values())gl.deleteTexture(t);modelTextures.clear();if(texture)gl.deleteTexture(texture);if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs)}
 function shader(type,src){const s=gl.createShader(type);if(!s)throw Error('GPU 着色器资源不足');gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('GPU 着色器编译失败')}return s}
 try{
  vs=shader(gl.VERTEX_SHADER,'attribute vec3 aPos;attribute vec3 aNormal;attribute vec3 aColor;attribute vec2 aUV;varying mediump vec2 vUV;uniform mat4 uMVP;uniform vec4 uLantern;varying mediump vec3 vColor;varying mediump vec3 vPos;varying mediump vec3 vNormal;void main(){vUV=aUV;vPos=aPos;vNormal=aNormal;float lit=0.40+0.60*max(dot(normalize(aNormal),normalize(vec3(0.45,0.9,0.35))),0.0);vec3 delta=uLantern.xyz-aPos;float dist2=dot(delta,delta);float point=max(dot(normalize(aNormal),delta*inversesqrt(max(dist2,0.0001))),0.0)/(1.0+dist2*0.65);vColor=aColor*clamp(lit*(1.0-0.65*uLantern.w)+1.25*point*uLantern.w,0.0,1.0);gl_Position=uMVP*vec4(aPos,1.0);}');
  fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying mediump vec3 vColor;varying mediump vec3 vPos;varying mediump vec3 vNormal;uniform float uPattern;uniform float uScale;uniform sampler2D uImage;uniform int uModelUV;varying mediump vec2 vUV;void main(){if(uModelUV==1){gl_FragColor=vec4(vColor*texture2D(uImage,vUV).rgb,1.0);return;}vec3 n=abs(vNormal);vec2 uv=n.y>0.5?vPos.xz:(n.x>0.5?vPos.zy:vPos.xy);uv*=uScale;float f=1.0;if(uPattern>0.5&&uPattern<1.5){f=0.72+0.28*mod(floor(uv.x)+floor(uv.y),2.0);}else if(uPattern>1.5&&uPattern<2.5){float row=floor(uv.y);vec2 q=fract(vec2(uv.x+0.5*mod(row,2.0),uv.y));if(q.x<0.07||q.y<0.09)f=0.48;}else if(uPattern>2.5&&uPattern<3.5){f=0.72+0.28*step(0.5,fract(uv.x));}vec3 tex=uPattern>3.5?texture2D(uImage,fract(uv)).rgb:vec3(1.0);gl_FragColor=vec4(vColor*f*tex,1.0);}');
  program=gl.createProgram();if(!program)throw Error('GPU 程序资源不足');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('GPU 程序链接失败');
  buffer=gl.createBuffer();if(!buffer)throw Error('GPU 缓冲区不足');const mvp=gl.getUniformLocation(program,'uMVP'),pattern=gl.getUniformLocation(program,'uPattern'),scale=gl.getUniformLocation(program,'uScale'),image=gl.getUniformLocation(program,'uImage'),lantern=gl.getUniformLocation(program,'uLantern'),uvMode=gl.getUniformLocation(program,'uModelUV'),uvAttr=gl.getAttribLocation(program,'aUV'),attrs=['aPos','aNormal','aColor'].map(n=>gl.getAttribLocation(program,n));
  if(mvp===null||pattern===null||scale===null||image===null||lantern===null||uvMode===null||uvAttr<0||attrs.some(n=>n<0))throw Error('GPU 属性不完整');
  texture=gl.createTexture();if(!texture)throw Error('GPU 纹理资源不足');
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255]));
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  return {draw(world,state,azimuth){if(disposed||gl.isContextLost())throw Error('WebGL 上下文不可用');const batches=voxelUVBatches(world,state),player=world.playerModel?(world.playerModel.mesh.texture?[]:playerModelVertices(world.playerModel,state)):null,base=voxelMesh(world,state,player,true),fx=effectVertices(world,state);let data=base;if(fx.length){data=new Float32Array(base.length+fx.length);data.set(base);data.set(fx,base.length)}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.10,.16,.21,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12)});gl.disableVertexAttribArray(uvAttr);gl.vertexAttrib2f(uvAttr,0,0);gl.uniform1i(uvMode,0);gl.uniformMatrix4fv(mvp,false,voxelCamera(world,state,azimuth,canvas.width/canvas.height));const m=voxelPatternUniforms(world.materials),count=base.length/9,actorCount=player?player.length/9:actorParts(state,world.materials?.actor).length*36;gl.uniform4f(lantern,...lanternUniform(world,state));gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(image,0);
  if(m.pattern===4&&textureKey!==world.materials.texture){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,32,32,0,gl.RGB,gl.UNSIGNED_BYTE,textureBytes(world.materials.texture));textureKey=world.materials.texture}
  gl.uniform1f(pattern,m.pattern);gl.uniform1f(scale,m.scale);gl.drawArrays(gl.TRIANGLES,0,count-actorCount);gl.uniform1f(pattern,0);gl.drawArrays(gl.TRIANGLES,count-actorCount,actorCount+fx.length/9);
  const used=new Set(batches.map(b=>b.texture));
  for(const [key,t] of modelTextures)if(!used.has(key)){gl.deleteTexture(t);modelTextures.delete(key)}
  for(const b of batches){
   let t=modelTextures.get(b.texture);
   if(!t){t=gl.createTexture();if(!t)throw Error('GPU 模型纹理不足');modelTextures.set(b.texture,t);gl.bindTexture(gl.TEXTURE_2D,t);
    for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,32,32,0,gl.RGB,gl.UNSIGNED_BYTE,textureBytes(b.texture));
   }else gl.bindTexture(gl.TEXTURE_2D,t);
   gl.uniform1i(uvMode,1);gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.DYNAMIC_DRAW);
   attrs.forEach((a,i)=>gl.vertexAttribPointer(a,3,gl.FLOAT,false,44,i*12));
   gl.enableVertexAttribArray(uvAttr);gl.vertexAttribPointer(uvAttr,2,gl.FLOAT,false,44,36);
   gl.drawArrays(gl.TRIANGLES,0,b.data.length/11);
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('GPU 绘制失败')},dispose};
 }catch(e){dispose();throw e}
}
