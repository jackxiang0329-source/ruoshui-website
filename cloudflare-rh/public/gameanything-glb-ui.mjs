import {importTexturedGLB,validateStaticAsset,staticAssetProjection} from './gameanything-glb.mjs';
const $=id=>document.getElementById(id),canvas=$('gaAssetCanvas'),status=$('gaAssetStatus'),file=$('gaAssetFile');
let current=null,angle=Math.PI/4,epoch=0;
export function currentMesh(){return current?validateStaticAsset(current):null}
const sample={version:1,positions:[-1,0,-1,1,0,-1,1,0,1,-1,0,1,0,1.8,0],indices:[0,2,1,0,3,2,0,1,4,1,2,4,2,3,4,3,0,4]};
function draw(){
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 ctx.fillStyle='#203240';ctx.fillRect(0,0,canvas.width,canvas.height);
 if(!current)return;
 for(const t of staticAssetProjection(current,angle,canvas.width,canvas.height)){
  const p=t.points;ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);ctx.lineTo(p[1][0],p[1][1]);ctx.lineTo(p[2][0],p[2][1]);ctx.closePath();
  ctx.fillStyle=t.color?'rgb('+t.color.join(',')+')':'#94abb8';ctx.fill();ctx.strokeStyle='#304d5a';ctx.stroke();
 }
}
function set(asset){epoch++;current=asset;angle=Math.PI/4;draw();$('gaAssetExport').disabled=!asset;$('gaAssetLeft').disabled=!asset;$('gaAssetRight').disabled=!asset;status.textContent=asset?'已验证：'+asset.positions.length/3+'个顶点、'+asset.indices.length/3+'个三角面。'+(asset.texture?'含32×32内嵌贴图；本页按顶点近似采样，WebGL游戏使用片元UV。':'支持基础色预览。')+' 不代表完整glTF或PBR兼容。':'未载入资产。'}
file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;set(null);const ticket=epoch;try{if(!f.size||f.size>2*1024*1024)throw Error('资产文件须在2 MiB内');const data=await f.arrayBuffer();if(ticket!==epoch)return;const asset=f.name.toLowerCase().endsWith('.glb')?await importTexturedGLB(data):f.name.toLowerCase().endsWith('.json')?validateStaticAsset(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))):null;if(ticket!==epoch)return;if(!asset)throw Error('仅支持GLB及本工具导出的静态JSON');set(asset)}catch(e){if(ticket===epoch)status.textContent='导入失败：'+e.message}};
$('gaAssetSample').onclick=()=>set(validateStaticAsset(sample));$('gaAssetClear').onclick=()=>set(null);
$('gaAssetLeft').onclick=()=>{if(current){angle-=Math.PI/8;draw()}};$('gaAssetRight').onclick=()=>{if(current){angle+=Math.PI/8;draw()}};
$('gaAssetExport').onclick=()=>{if(!current)return;const u=URL.createObjectURL(new Blob([JSON.stringify(current)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='ruoshui-static-asset.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
addEventListener('pagehide',()=>{epoch++;set(null)});set(null);
