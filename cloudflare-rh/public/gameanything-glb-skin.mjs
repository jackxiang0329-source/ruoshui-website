import {importGLBSkinData} from './gameanything-glb.mjs';
import {normalizeSceneMesh} from './gameanything-scene-models.mjs';
import {validatePlayerRig} from './gameanything-rig.mjs';
import {validatePlayerModel} from './gameanything-player-model.mjs';
// The existing mesh normalization is an affine uniform transform plus quantization.
// Transform the rest-pose joint pivots by precisely the same affine transform.
export function convertGLBSkin(asset,skin){
 const p=asset.positions,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<p.length;i++){const k=i%3;lo[k]=Math.min(lo[k],p[i]);hi[k]=Math.max(hi[k],p[i])}
 const span=Math.max(...hi.map((v,i)=>v-lo[i])),div=Math.max(span,Math.hypot(hi[0]-lo[0],hi[2]-lo[2]));
 const canonical=lo[1]===0&&Math.abs(lo[0]+hi[0])<=.0001&&Math.abs(lo[2]+hi[2])<=.0001&&div<=1.0002&&p.every(v=>Math.abs(v*10000-Math.round(v*10000))<1e-7);
 const center=[(hi[0]+lo[0])/2,lo[1],(hi[2]+lo[2])/2];
 const mesh=normalizeSceneMesh(asset);
 const rig=validatePlayerRig({version:2,joints:skin.pivots.map((p,i)=>({parent:skin.parents[i],pivot:canonical?p.slice():p.map((v,k)=>(v-center[k])/div)})),weights:skin.weights,clips:skin.clips},mesh.positions.length/3);
 return validatePlayerModel({mesh,rig,angle:0,scale:.7,color:'#ffffff'});
}
export async function importSkinnedGLB(buffer,decode){
 const {asset,skin}=await importGLBSkinData(buffer,decode);
 return convertGLBSkin(asset,skin);
}
