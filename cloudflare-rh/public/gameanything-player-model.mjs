import {validatePlayerRig,deformPlayerMesh} from './gameanything-rig.mjs';
import {validateStaticAsset} from './gameanything-glb.mjs';
import {normalizeSceneMesh,sceneModelVertices} from './gameanything-scene-models.mjs';
// A portable static visual replacement, never a new collision body. Optional local CPU rig.
export function validatePlayerModel(raw){
 const keys=['mesh','angle','scale','color'];
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.includes(k)&&k!=='rig')||!keys.every(k=>Object.hasOwn(raw,k)))throw Error('玩家模型字段无效');
 const {angle,scale,color}=raw;
 if(!Number.isInteger(angle)||angle<0||angle>=360||!Number.isFinite(scale)||scale<.15||scale>.8||typeof color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(color))throw Error('玩家模型变换或颜色无效');
 const mesh=validateStaticAsset(raw.mesh);
 if(mesh.positions.length>900||mesh.indices.length>900)throw Error('玩家模型最多300顶点和300三角面');
 const normalized=normalizeSceneMesh(mesh);
 // Reject geometry that disappears under normalization or rendering thresholds.
 const model={mesh:normalized,angle,scale,color:color.toLowerCase(),...(Object.hasOwn(raw,'rig')?{rig:validatePlayerRig(raw.rig,normalized.positions.length/3)}:{})};
 if(!playerModelVertices(model,{pos:{x:0,y:0,z:0}}).length)throw Error('玩家模型无可绘制三角面');
 return model;
}
export function playerModelVertices(model,state,uvOut){
 const x=Number.isFinite(state.x)?state.x:state.pos.x+.5,y=Number.isFinite(state.y)?state.y:state.pos.y+.5;
 const facing=Number.isFinite(state.facing)?state.facing:0,height=Number.isFinite(state.height)?state.height:0;
 // sceneModelVertices accepts numeric positions; only scene validation requires integer cells.
 const posed=model.rig?deformPlayerMesh(model.mesh,model.rig,state):model.mesh;
 const placed={...model,mesh:posed,x:x-.5,y:y-.5,z:state.pos.z,angle:model.angle+facing*180/Math.PI};
 let vertices=sceneModelVertices({models:[placed]},state,uvOut);
 // Blended opposite rotations may collapse every triangle. Keep a visible rest-pose fallback.
 if(model.rig&&!vertices.length)vertices=sceneModelVertices({models:[{...placed,mesh:model.mesh}]},state,uvOut);
 for(let i=1;i<vertices.length;i+=9)vertices[i]+=height;
 return vertices;
}
