import assert from 'node:assert/strict';
import {validatePlayerRig,rigRotations,rigRotate,rigPalette,deformPlayerMesh} from '../cloudflare-rh/public/gameanything-rig.mjs';
let n=0;const ok=v=>{assert.ok(v);n++},near=(a,b)=>ok(Math.abs(a-b)<1e-9);
let seed=42;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const joints=Array.from({length:8},(_,i)=>({parent:i-1,pivot:[rand()-.5,rand()-.5,rand()-.5]}));
const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)};
const identity=joints.map(()=>[0,0,0,1]),rotations=joints.map(()=>unit(Array.from({length:4},()=>rand()-.5)));
const weights=Array.from({length:300},()=>[Math.floor(rand()*8),Math.floor(rand()*8),rand()]);
const rig=validatePlayerRig({version:2,joints,weights,clips:{idle:{duration:60,frames:[{tick:0,rotations:identity},{tick:30,rotations},{tick:60,rotations:identity}]}}},300);
const mesh={positions:Array.from({length:900},()=>rand()-.5),normals:Array.from({length:300},()=>unit([rand()-.5,rand()-.5,rand()-.5])).flat(),indices:[0,1,2]};
function reference(state){
 const q=rigRotations(rig,state);
 function transform(p,id,normal){while(id>=0){const j=joints[id];p=rigRotate(q[id],normal?p:p.map((v,k)=>v-j.pivot[k]));if(!normal)p=p.map((v,k)=>v+j.pivot[k]);id=j.parent}return p}
 const positions=[],normals=[];
 for(let i=0;i<weights.length;i++){const [a,b,w]=weights[i];for(const [src,out,normal] of [[mesh.positions,positions,false],[mesh.normals,normals,true]]){const p=src.slice(i*3,i*3+3),u=transform(p,a,normal),v=transform(p,b,normal),r=u.map((x,k)=>x*w+v[k]*(1-w));out.push(...(normal?unit(r):r))}}
 return {positions,normals};
}

const samples=[];let checksum=0;
const bench=fn=>{const start=performance.now();for(let i=0;i<300;i++){const m=fn({ticks:i%60});checksum+=m.positions[i%900]}return performance.now()-start};
for(let i=0;i<3;i++){bench(reference);bench(s=>deformPlayerMesh(mesh,rig,s))}
for(let i=0;i<5;i++){const old=bench(reference),next=bench(s=>deformPlayerMesh(mesh,rig,s));samples.push({old,next})}
const median=k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[2];console.log(JSON.stringify({samples,oldMs:median('old'),newMs:median('next'),ratio:median('old')/median('next'),checksum}));
