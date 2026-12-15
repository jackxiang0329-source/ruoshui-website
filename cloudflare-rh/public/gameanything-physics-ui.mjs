import {validateVoxel,sampleVoxel,verifyVoxel} from './gameanything-voxel.mjs';
import {mountPhysics,standalonePhysics} from './gameanything-physics-view.mjs';
const $=id=>document.getElementById(id),input=$('gaPhysicsInput'),status=$('gaPhysicsStatus'),preview=$('gaPhysicsPreview');
let dispose=null,epoch=0;
function halt(){dispose?.();dispose=null;preview.replaceChildren()}
function read(){if(input.value.length>64000)throw Error('场景文本过长');return validateVoxel(JSON.parse(input.value))}
$('gaPhysicsStart').onclick=()=>{epoch++;try{const world=read();verifyVoxel(world);halt();dispose=mountPhysics(preview,world);status.textContent='场景已验证，请点击试玩区开始。'}catch(e){status.textContent='无法开始：'+e.message}};
$('gaPhysicsStop').onclick=()=>{epoch++;halt();status.textContent='已结束试玩并释放渲染资源。'};
$('gaPhysicsSample').onclick=()=>{epoch++;halt();input.value=JSON.stringify(sampleVoxel,null,2);status.textContent='已加载示例。'};
input.oninput=()=>{epoch++;halt();status.textContent='场景已修改，请重新开始。'};
$('gaPhysicsFile').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;try{if(!f.size||f.size>192000)throw Error('文件容量无效');const raw=await f.text();if(ticket!==epoch)return;if(raw.length>64000)throw Error('场景文本过长');const world=validateVoxel(JSON.parse(raw));halt();input.value=JSON.stringify(world,null,world.models?.length||world.playerModel?0:2);status.textContent='已载入地图，请开始试玩。'}catch(e){if(ticket===epoch)status.textContent=e.message}};
$('gaPhysicsExport').onclick=()=>{try{const world=read();verifyVoxel(world);const data=standalonePhysics(world),url=URL.createObjectURL(new Blob([data],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='ruoshui-physics.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='已发起离线游戏导出。'}catch(e){status.textContent=e.message}};
addEventListener('pagehide',()=>{epoch++;halt()});
$('gaPhysicsSample').onclick();
