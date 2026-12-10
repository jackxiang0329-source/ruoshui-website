import {sampleVoxel,validateVoxel,verifyVoxel} from './gameanything-voxel.mjs';
import {mountVoxel,standaloneVoxel} from './gameanything-voxel-view.mjs';
const $=id=>document.getElementById(id),input=$('gaVoxelInput'),status=$('gaVoxelStatus'),preview=$('gaVoxelPreview'),file=$('gaVoxelFile');
let epoch=0;
function set(world){epoch++;input.value=JSON.stringify(world,null,2);preview.replaceChildren();status.textContent='场景已载入，请验证。'}
function read(){if(input.value.length>12000)throw Error('场景文本过长');return validateVoxel(JSON.parse(input.value))}
function attempt(fn){try{const world=read(),v=verifyVoxel(world);fn(world);status.textContent='跨层路线回放通过：'+v.coins+'枚金币，'+v.moves+'步（非最短路线保证）。'}catch(e){status.textContent='未完成：'+e.message}}
function save(data,name,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
input.oninput=()=>{epoch++;preview.replaceChildren();status.textContent='场景已修改，请重新验证。'};
file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;const ticket=++epoch;try{if(!f.size||f.size>36000)throw Error('文件容量无效');const raw=await f.text();if(ticket!==epoch)return;if(raw.length>12000)throw Error('场景文本过长');set(validateVoxel(JSON.parse(raw)))}catch(e){if(ticket===epoch)status.textContent=e.message}};
$('gaVoxelSample').onclick=()=>set(sampleVoxel);
$('gaVoxelVerify').onclick=()=>attempt(()=>{});
$('gaVoxelPlay').onclick=()=>attempt(world=>mountVoxel(preview,world));
$('gaVoxelJson').onclick=()=>attempt(world=>save(JSON.stringify(world,null,2),'ruoshui-voxel.json','application/json'));
$('gaVoxelHtml').onclick=()=>attempt(world=>save(standaloneVoxel(world),'ruoshui-voxel.html','text/html;charset=utf-8'));
set(sampleVoxel);
