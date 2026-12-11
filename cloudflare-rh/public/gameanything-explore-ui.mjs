import {validateGrid} from './gameanything-grid.mjs';
import {mountExplore,standaloneExplore,sampleGrid} from './gameanything-explore.mjs';
import {verifyMaze} from './gameanything-maze-generator.mjs';
const $=id=>document.getElementById(id),input=$('gaExploreInput'),file=$('gaExploreFile'),status=$('gaExploreStatus'),preview=$('gaExplorePreview');
let revision=0;
const read=()=>validateGrid(JSON.parse(input.value));
function set(map){revision++;input.value=JSON.stringify(map,null,2);preview.replaceChildren();status.textContent='场景已载入，请验证或试玩。'}
function attempt(fn){try{const map=read();const v=verifyMaze(map);fn(map);status.textContent='地图通关验证：'+v.coins+' 枚金币，'+v.moves+' 步；不是最短路线保证。'}catch(e){status.textContent='未完成：'+e.message}}
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('gaExploreSample').onclick=()=>set(sampleGrid);
input.oninput=()=>{revision++;preview.replaceChildren();status.textContent='地图已修改，请重新验证。'};
file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;const ticket=++revision;try{if(!f.size||f.size>24000)throw Error('地图文件须不超过24 KB');const raw=await f.text();if(ticket!==revision)return;if(raw.length>8000)throw Error('地图文本超过8000字符');set(validateGrid(JSON.parse(raw)))}catch(e){if(ticket===revision)status.textContent=e.message}};
$('gaExploreVerify').onclick=()=>attempt(()=>{});
$('gaExplorePlay').onclick=()=>attempt(map=>mountExplore(preview,map));
$('gaExploreJson').onclick=()=>attempt(map=>save(JSON.stringify(map,null,2),'ruoshui-explore.json','application/json'));
$('gaExploreHtml').onclick=()=>attempt(map=>save(standaloneExplore(map),'ruoshui-explore.html','text/html;charset=utf-8'));
set(sampleGrid);
