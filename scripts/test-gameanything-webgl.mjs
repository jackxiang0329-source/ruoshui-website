import assert from 'node:assert/strict';
import {sampleVoxel,createVoxelState,moveVoxel} from '../cloudflare-rh/public/gameanything-voxel.mjs';
import {voxelMatrixMultiply,voxelPerspective,voxelLookAt,voxelCamera,voxelMesh,voxelUVBatches,createVoxelGL} from '../cloudflare-rh/public/gameanything-voxel-webgl.mjs';
import {standalonePhysics} from '../cloudflare-rh/public/gameanything-physics-view.mjs';
import {standaloneVoxel,mountVoxel} from '../cloudflare-rh/public/gameanything-voxel-view.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},eq=(a,b)=>{assert.deepEqual(a,b);n++},bad=f=>{assert.throws(f);n++};
const state=createVoxelState(sampleVoxel),I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const transform=(m,p)=>Array.from({length:4},(_,r)=>p.reduce((sum,v,i)=>sum+m[i*4+r]*v,0));
eq(Array.from(voxelMatrixMultiply(I,I)),Array.from(I));
const view=voxelLookAt([0,0,5],[0,0,0]);eq(transform(view,[0,0,5,1]),[0,0,0,1]);
const projection=voxelPerspective(Math.PI/4,1.5,.1,100);
for(const [z,expected] of [[-.1,-1],[-100,1]]){const p=transform(projection,[0,0,z,1]);ok(Math.abs(p[2]/p[3]-expected)<1e-5)}
for(const params of [[0,1,.1,10],[1,0,.1,10],[1,1,0,10],[1,1,10,1]])bad(()=>voxelPerspective(...params));
bad(()=>voxelLookAt([0,1,0],[0,0,0]));bad(()=>voxelCamera(sampleVoxel,state,NaN,1));
for(let angle=0;angle<Math.PI*2;angle+=Math.PI/4){const m=voxelCamera(sampleVoxel,state,angle,640/420);ok([...m].every(Number.isFinite));const p=transform(m,[1.5,.3,1.5,1]);ok(Math.abs(p[0])<1e-5&&Math.abs(p[1])<1e-5&&p[3]>0)}
const mesh=voxelMesh(sampleVoxel,state);ok(mesh instanceof Float32Array);ok(mesh.length>0&&mesh.length%324===0);ok([...mesh].every(Number.isFinite));
for(let i=0;i<mesh.length;i+=9){ok(Math.abs(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])-1)<1e-7);ok(mesh.slice(i+6,i+9).every(v=>v>=0&&v<=1))}
const collected=moveVoxel(sampleVoxel,moveVoxel(sampleVoxel,state,'east'),'east');
eq(voxelMesh(sampleVoxel,collected).length,mesh.length-324);
const high={...state,pos:{x:2,y:2,z:1}};ok(voxelMesh(sampleVoxel,high).length>mesh.length);
function fakeGL(mode='ok'){
 const calls=[],gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,DEPTH_TEST:5,LEQUAL:6,COLOR_BUFFER_BIT:8,DEPTH_BUFFER_BIT:16,ARRAY_BUFFER:17,DYNAMIC_DRAW:18,FLOAT:19,TRIANGLES:20,NO_ERROR:0,
 createShader:t=>({t}),createProgram:()=>({}),createBuffer:()=>({}),createTexture:()=>({}),getShaderParameter:()=>mode!=='compile',getProgramParameter:()=>mode!=='link',getUniformLocation:()=>({}),getAttribLocation:(p,k)=>['aPos','aNormal','aColor','aUV'].indexOf(k),isContextLost:()=>mode==='lost',getError:()=>mode==='draw'?1:0};
 for(const name of ['shaderSource','compileShader','attachShader','linkProgram','enable','depthFunc','viewport','clearColor','clear','useProgram','bindBuffer','bufferData','enableVertexAttribArray','disableVertexAttribArray','vertexAttrib2f','vertexAttribPointer','uniformMatrix4fv','uniform1f','uniform4f','uniform1i','activeTexture','bindTexture','texParameteri','texImage2D','pixelStorei','deleteTexture','drawArrays','deleteBuffer','deleteProgram','deleteShader'])gl[name]=(...args)=>calls.push([name,...args]);
 return {gl,calls,canvas:{width:640,height:420,getContext:()=>gl}};
}
const f=fakeGL(),gpu=createVoxelGL(f.canvas);gpu.draw(sampleVoxel,state,0);
ok(f.calls.some(c=>c[0]==='enable'&&c[1]===f.gl.DEPTH_TEST));eq(f.calls.filter(c=>c[0]==='drawArrays').reduce((sum,c)=>sum+c[3],0),mesh.length/9);ok(f.calls.filter(c=>c[0]==='drawArrays').length===2);gpu.dispose();gpu.dispose();eq(f.calls.filter(c=>c[0]==='deleteBuffer').length,1);eq(f.calls.filter(c=>c[0]==='deleteShader').length,2);bad(()=>gpu.draw(sampleVoxel,state,0));
for(const mode of ['compile','link']){const f=fakeGL(mode);bad(()=>createVoxelGL(f.canvas));ok(f.calls.some(c=>c[0]==='deleteShader'))}
for(const mode of ['lost','draw']){const f=fakeGL(mode),g=createVoxelGL(f.canvas);bad(()=>g.draw(sampleVoxel,state,0));g.dispose()}
bad(()=>createVoxelGL({getContext:()=>null}));
for(const mode of ['isometric','webgl']){const html=standaloneVoxel({...sampleVoxel,title:'</script><script>alert(1)</script>'},mode);ok(html.includes("connect-src 'none'"));ok(!html.includes('</script><script>alert(1)'));ok(html.includes('function createVoxelGL'));new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);n++}
bad(()=>standaloneVoxel(sampleVoxel,'invalid'));
const texFixture=fakeGL(),texGPU=createVoxelGL(texFixture.canvas);
const tex='a1b2c3'.repeat(1024),textured={...sampleVoxel,materials:{pattern:'image',texture:tex}};
texGPU.draw(textured,state,0);texGPU.draw(textured,state,1);
const uploads=texFixture.calls.filter(c=>c[0]==='texImage2D');
eq(uploads.length,2);eq(uploads[1][4],32);eq(uploads[1][5],32);eq(uploads[1][9].length,3072);eq(Array.from(uploads[1][9].slice(0,3)),[161,178,195]);
eq(texFixture.calls.filter(c=>c[0]==='uniform1f').map(c=>c[2]),[4,4,0,4,4,0]);
texGPU.draw({...textured,materials:{pattern:'image',texture:'ffffff'.repeat(1024)}},state,0);
eq(texFixture.calls.filter(c=>c[0]==='texImage2D').length,3);
texGPU.draw(sampleVoxel,state,0);eq(texFixture.calls.filter(c=>c[0]==='texImage2D').length,3);
texGPU.dispose();texGPU.dispose();eq(texFixture.calls.filter(c=>c[0]==='deleteTexture').length,1);
const fxFixture=fakeGL(),fxGPU=createVoxelGL(fxFixture.canvas);
const fxWorld={...sampleVoxel,materials:{lighting:'lantern',sparks:true}};
const fxState={...state,ticks:18,bursts:[{x:2.5,y:.25,z:.5,tick:0,floor:0}]};
fxGPU.draw(fxWorld,fxState,0);
eq(fxFixture.calls.filter(c=>c[0]==='uniform4f').map(c=>c.slice(2)),[[.5,.95,.5,1]]);
eq(fxFixture.calls.filter(c=>c[0]==='drawArrays').reduce((sum,c)=>sum+c[3],0),voxelMesh(fxWorld,fxState).length/9+240);
fxGPU.dispose();
const outfitFixture=fakeGL(),outfitGPU=createVoxelGL(outfitFixture.canvas);
for(const [accessory,parts] of [['none',12],['cap',14],['pack',13],['helmet',13]]){
 const w={...sampleVoxel,materials:{actor:{accessory},pattern:'checker'}};
 const offset=outfitFixture.calls.length;outfitGPU.draw(w,state,0);
 const calls=outfitFixture.calls.slice(offset),draws=calls.filter(c=>c[0]==='drawArrays');
 eq(draws.length,2);eq(draws[1][3],parts*36);eq(draws[1][2],draws[0][3]);
 eq(draws[0][3]+draws[1][3],voxelMesh(w,state).length/9);
 eq(calls.filter(c=>c[0]==='uniform1f').map(c=>c[2]),[1,4,0]);
}
outfitGPU.dispose();
const customFixture=fakeGL(),customGPU=createVoxelGL(customFixture.canvas);
const customWorld={...sampleVoxel,materials:{pattern:'checker'},playerModel:{mesh:{version:1,positions:[-.25,0,0,.25,0,0,0,.5,0],indices:[0,1,2,0,0,0]},angle:0,scale:.7,color:'#aabbcc'}};
customGPU.draw(customWorld,state,0);
const customDraws=customFixture.calls.filter(c=>c[0]==='drawArrays');
eq(customDraws.length,2);eq(customDraws[1][3],3);eq(customDraws[1][2],customDraws[0][3]);
eq(customDraws[0][3]+customDraws[1][3],voxelMesh(customWorld,state).length/9);
eq(customFixture.calls.filter(c=>c[0]==='uniform1f').map(c=>c[2]),[1,4,0]);customGPU.dispose();
const uvFixture=fakeGL(),uvGPU=createVoxelGL(uvFixture.canvas);
const red='ff0000'.repeat(1024),green='00ff00'.repeat(1024),blue='0000ff'.repeat(1024);
const uvMesh={version:1,positions:[-.25,0,0,.25,0,0,0,.5,0],indices:[0,1,2,0,0,0],uv:[0,0,1,0,.5,1],texture:red};
const model={mesh:uvMesh,x:1,y:0,z:0,angle:0,scale:.7,color:'#ffffff'};
const uvWorld={...sampleVoxel,materials:{pattern:'image',texture:blue},models:[model,{...model,z:1,mesh:{...uvMesh,texture:green}}],playerModel:{mesh:{...uvMesh,texture:green},angle:0,scale:.7,color:'#ffffff'}};
const batches=voxelUVBatches(uvWorld,state);eq(batches.length,2);eq(batches.map(b=>b.texture),[red,green]);
for(const b of batches){eq(b.data.length,33);eq([0,1,2].flatMap(i=>Array.from(b.data.slice(i*11+9,i*11+11))),[0,0,1,0,.5,1]);eq(Array.from(b.data.slice(6,9)),[1,1,1]);ok(Array.from(b.data).every(Number.isFinite))}
eq(voxelUVBatches(uvWorld,high).length,3);
uvGPU.draw(uvWorld,state,0);
const draw=uvFixture.calls.filter(c=>c[0]==='drawArrays');
eq(draw.length,4);eq(draw.slice(2).map(c=>c[3]),[3,3]);eq(draw.reduce((n,c)=>n+c[3],0),voxelMesh(uvWorld,state).length/9);
eq(uvFixture.calls.filter(c=>c[0]==='texImage2D').length,4);
ok(uvFixture.calls.some(c=>c[0]==='vertexAttribPointer'&&c[1]===3&&c[2]===2&&c[5]===44&&c[6]===36));
ok(uvFixture.calls.some(c=>c[0]==='shaderSource'&&c[2].includes('texture2D(uImage,vUV)')));
uvGPU.draw(uvWorld,state,1);eq(uvFixture.calls.filter(c=>c[0]==='texImage2D').length,4);
uvGPU.draw({...uvWorld,playerModel:{...uvWorld.playerModel,mesh:uvMesh}},state,0);eq(uvFixture.calls.filter(c=>c[0]==='texImage2D').length,4);eq(uvFixture.calls.filter(c=>c[0]==='deleteTexture').length,1);
uvGPU.draw(sampleVoxel,state,0);eq(uvFixture.calls.filter(c=>c[0]==='deleteTexture').length,2);
uvGPU.dispose();uvGPU.dispose();eq(uvFixture.calls.filter(c=>c[0]==='deleteTexture').length,3);
const exportWorld={...sampleVoxel,models:[model],playerModel:uvWorld.playerModel,materials:uvWorld.materials};
for(const html of [standaloneVoxel(exportWorld,'webgl'),standalonePhysics(exportWorld)]){
 const code=html.match(/<script>([\s\S]*)<\/script>/)[1],api=new Function(code.slice(0,code.lastIndexOf('\nmount'))+'\nreturn {voxelUVBatches,createVoxelGL}')();
 const offline=fakeGL(),engine=api.createVoxelGL(offline.canvas);engine.draw(exportWorld,state,0);
 eq(offline.calls.filter(c=>c[0]==='drawArrays').length,4);eq(offline.calls.filter(c=>c[0]==='texImage2D').length,4);
 eq(api.voxelUVBatches(exportWorld,state).map(b=>b.texture),[red,green]);engine.dispose();eq(offline.calls.filter(c=>c[0]==='deleteTexture').length,3);
}
console.log('GameAnything WebGL 数学、网格、模拟GPU与离线导出：'+n+'项断言通过');
