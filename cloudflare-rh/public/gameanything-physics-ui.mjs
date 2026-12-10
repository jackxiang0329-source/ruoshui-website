import {validateVoxel,sampleVoxel,verifyVoxel} from './gameanything-voxel.mjs';
import {createPhysicsState,advancePhysics,climbPhysics} from './gameanything-physics.mjs';
import {createVoxelGL} from './gameanything-voxel-webgl.mjs';
const $=id=>document.getElementById(id),input=$('gaPhysicsInput'),status=$('gaPhysicsStatus'),view=$('gaPhysicsCanvas'),fallback=$('gaPhysicsMap');
let world=null,state=null,gpu=null,frame=0,last=null,acc=0,epoch=0,azimuth=Math.PI/4,dirty=true;
const held=new Set(),pointers=new Map();
function resetInput(){held.clear();pointers.clear()}
function halt(){if(frame)cancelAnimationFrame(frame);frame=0;last=null;acc=0;resetInput();gpu?.dispose();gpu=null;world=null;state=null;fallback.textContent='';view.style.display='none'}
function failGPU(){gpu?.dispose();gpu=null;view.style.display='none';dirty=true}
function show(){
 if(!state)return;
 if(gpu){try{gpu.draw(world,state,azimuth)}catch{failGPU()}}
 const pos=state.pos;
 fallback.textContent=world.layers[pos.z].map((r,y)=>[...r].map((c,x)=>x===pos.x&&y===pos.y?'@':c==='C'&&state.coins.includes(pos.z+':'+y+':'+x)?'.':c).join(' ')).join('\n');
 const total=world.layers.flat().join('').split('C').length-1;
 status.textContent=(state.won?'通关！':'试玩中')+' · 楼层 '+(pos.z+1)+' · 金币 '+state.coins.length+'/'+total+' · 坐标 '+state.x.toFixed(2)+', '+state.y.toFixed(2)+' · 跳跃高度 '+state.height.toFixed(2)+' · '+(gpu?'WebGL':'文字地图备用模式');
 dirty=false;
}
function animate(t){
 if(!world||!state){frame=0;return}
 const elapsed=last===null?0:Math.max(0,(t-last)/1000);last=t;
 const actions=Object.fromEntries([...held,...pointers.values()].map(a=>[a,true]));
 const before=state,result=advancePhysics(world,state,actions,acc,elapsed);state=result.state;acc=result.accumulator;
 if(before.x!==state.x||before.y!==state.y||before.height!==state.height||before.coins.length!==state.coins.length||before.won!==state.won)dirty=true;
 if(dirty)show();
 if(state.won){resetInput();frame=0;last=null;return}
 frame=requestAnimationFrame(animate);
}
function read(){if(input.value.length>12000)throw Error('场景文本过长');return validateVoxel(JSON.parse(input.value))}
function start(){
 epoch++;
 try{const next=read();verifyVoxel(next);halt();world=next;state=createPhysicsState(world);try{gpu=createVoxelGL(view);view.style.display='block'}catch{failGPU()}dirty=true;show();view.style.display=gpu?'block':'none';frame=requestAnimationFrame(animate);$('gaPhysicsControls').focus()}
 catch(e){status.textContent='无法开始：'+e.message}
}
const keyMap={ArrowUp:'north',ArrowDown:'south',ArrowLeft:'west',ArrowRight:'east',KeyW:'north',KeyS:'south',KeyA:'west',KeyD:'east',Space:'jump'};
const controls=$('gaPhysicsControls');
controls.addEventListener('keydown',e=>{if(!world)return;const a=Object.hasOwn(keyMap,e.code)?keyMap[e.code]:Object.hasOwn(keyMap,e.key)?keyMap[e.key]:null;if(a){e.preventDefault();held.add(a)}else if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();if(!e.repeat)climb(e.key==='PageUp'?'up':'down')}});
controls.addEventListener('keyup',e=>{const a=Object.hasOwn(keyMap,e.code)?keyMap[e.code]:Object.hasOwn(keyMap,e.key)?keyMap[e.key]:null;if(a){e.preventDefault();held.delete(a)}});
function climb(a){if(!world||!state)return;const next=climbPhysics(world,state,a);if(next===state){status.textContent='请站在配对梯子中心并落地后上下楼。';return}state=next;dirty=true;show()}
for(const a of ['north','south','west','east','jump']){
 const b=$('gaPhys-'+a);
 b.addEventListener('pointerdown',e=>{if(!world||state.won||e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,a)});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,e=>pointers.delete(e.pointerId));
}
$('gaPhys-up').onclick=()=>climb('up');$('gaPhys-down').onclick=()=>climb('down');
$('gaPhys-left').onclick=()=>{azimuth-=Math.PI/4;dirty=true;if(state)show()};
$('gaPhys-right').onclick=()=>{azimuth+=Math.PI/4;dirty=true;if(state)show()};
view.addEventListener('webglcontextlost',e=>{e.preventDefault();failGPU();show()});
controls.addEventListener('focusout',e=>{if(!controls.contains(e.relatedTarget))resetInput()});
addEventListener('blur',resetInput);addEventListener('pagehide',()=>{epoch++;halt()});
document.addEventListener('visibilitychange',()=>{resetInput();last=null;acc=0});
input.oninput=()=>{epoch++;halt();status.textContent='场景已修改，请重新开始。'};
$('gaPhysicsSample').onclick=()=>{epoch++;halt();input.value=JSON.stringify(sampleVoxel,null,2);status.textContent='已加载示例。'};
$('gaPhysicsFile').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;try{if(!f.size||f.size>36000)throw Error('文件容量无效');const raw=await f.text();if(ticket!==epoch)return;if(raw.length>12000)throw Error('场景文本过长');const next=validateVoxel(JSON.parse(raw));halt();input.value=JSON.stringify(next,null,2);status.textContent='已载入地图，请开始试玩。'}catch(e){if(ticket===epoch)status.textContent=e.message}};
$('gaPhysicsStart').onclick=start;$('gaPhysicsStop').onclick=()=>{epoch++;halt();status.textContent='已结束试玩并释放渲染资源。'};
$('gaPhysicsSample').onclick();
