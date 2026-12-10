import {readStoredAssets,ASSET_DB_CHANNEL} from './gameanything-asset-db.mjs';
import {importSkinnedGLB} from './gameanything-glb-skin.mjs';
import {validatePlayerModel} from './gameanything-player-model.mjs';
import {validateSceneModels} from './gameanything-scene-models.mjs';
import {applySceneAsset} from './gameanything-asset-library.mjs';
import {actorAppearance,actorPreset} from './gameanything-actor.mjs';
import {prepareLocalTexture} from './gameanything-texture.mjs';
import {defaultVoxelMaterials,validateVoxelMaterials} from './gameanything-materials.mjs';
import {sampleVoxel,validateVoxel,verifyVoxel} from './gameanything-voxel.mjs';
import {voxelDraft,paintVoxel,pairVoxelLadder,blankVoxel} from './gameanything-voxel-editor.mjs';
import {mountVoxel,standaloneVoxel} from './gameanything-voxel-view.mjs';
const $=id=>document.getElementById(id),input=$('gaVoxelInput'),status=$('gaVoxelStatus'),preview=$('gaVoxelPreview'),file=$('gaVoxelFile');
let epoch=0,disposePreview=null;
function clearPreview(){disposePreview?.();disposePreview=null;preview.replaceChildren()}
const editor=$('gaVoxelEditor'),layer=$('gaVoxelLayer'),symbols={'.':'空地','#':'墙','S':'出生点','C':'金币','G':'出口','L':'梯子'};
function draft(){if(input.value.length>64000)throw Error('场景文本过长');return voxelDraft(JSON.parse(input.value))}
function draw(){const world=draft(),z=Math.max(0,Math.min(world.layers.length-1,Number(layer.value)||0));layer.replaceChildren();for(let i=0;i<world.layers.length;i++){const o=document.createElement('option');o.value=String(i);o.textContent='第 '+(i+1)+' 层';layer.append(o)}layer.value=String(z);editor.replaceChildren();editor.style.cssText='display:grid;grid-template-columns:repeat('+world.layers[0][0].length+',minmax(0,1fr));max-width:540px;gap:2px';world.layers[z].forEach((row,y)=>[...row].forEach((c,x)=>{const b=document.createElement('button');b.type='button';const model=(world.models??[]).find(m=>m.x===x&&m.y===y&&m.z===z);b.textContent=model?(model.solid?'X':'M'):c;b.style.cssText='aspect-ratio:1;min-width:0;padding:0;color:#183b31;background:'+(model?(model.solid?'#e1a18e':'#b9cce5'):({'.':'#edf3ef','#':'#94a9b4','S':'#71b9ff','C':'#f7d768','G':'#55c28d','L':'#c6a778'}[c]));b.setAttribute('aria-label','第 '+(y+1)+' 行第 '+(x+1)+' 列 '+(model?(model.solid?'整格碰撞模型':'可穿过装饰模型'):symbols[c]));b.onclick=()=>{try{const tool=$('gaVoxelTile').value;const next=tool==='pair'?pairVoxelLadder(draft(),x,y,z):paintVoxel(draft(),x,y,z,tool);set(next);editor.children[y*row.length+x]?.focus()}catch(e){status.textContent=e.message}};editor.append(b)}))}
function safelyDraw(){try{draw()}catch(e){editor.replaceChildren();status.textContent=e.message}}
const materialKeys=['floor','wall','ladder','coin','goal','pattern','scale'];
const actorKeys=['shirt','pants','skin','shoes','accent','accessory'];
function syncActor(raw){$('gaActorPreset').value='';const a=actorAppearance(raw??{});for(const k of actorKeys)$('gaActor-'+k).value=a[k]}
function syncMaterials(world){const m=world.materials??defaultVoxelMaterials();syncActor(m.actor);for(const k of materialKeys)$('gaMat-'+k).value=String(m[k]);$('gaMat-lighting').value=m.lighting??'classic';$('gaMat-sparks').checked=m.sparks===true;$('gaMatTextureStatus').textContent=m.texture?'已有32×32贴图':'未导入贴图'}
function syncModels(world){const list=$('gaModelList');list.replaceChildren();$('gaModelSolid').checked=false;const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='请选择要修改的模型';list.append(placeholder);(world.models??[]).forEach((m,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent='模型 '+(i+1)+' · 第'+(m.z+1)+'层 ('+(m.x+1)+','+(m.y+1)+') · '+(m.solid?'整格障碍':'装饰');list.append(o)});$('gaModelUpdate').disabled=$('gaModelRemove').disabled=true;}
function syncPlayer(world){const p=world.playerModel;$('gaRigInput').value=p?.rig?JSON.stringify(p.rig):'';$('gaRigApply').disabled=!p;$('gaRigRemove').disabled=!p?.rig;for(const [k,v] of [['Angle',p?.angle??0],['Scale',p?.scale??.7],['Color',p?.color??'#94abb8']])$('gaPlayer'+k).value=String(v);$('gaPlayerUpdate').disabled=$('gaPlayerReset').disabled=!p;$('gaPlayerStatus').textContent=p?(p.rig?'使用本地骨骼动画模型':'使用静态玩家模型')+'；程序化角色配色保留':'使用程序化角色';}
function set(world){syncMaterials(world);syncModels(world);syncPlayer(world);epoch++;input.value=JSON.stringify(world,null,world.models?.length||world.playerModel?0:2);clearPreview();status.textContent='场景草稿已修改，请验证。';safelyDraw()}
function read(){if(input.value.length>64000)throw Error('场景文本过长');return validateVoxel(JSON.parse(input.value))}
function attempt(fn){try{const world=read(),v=verifyVoxel(world);fn(world);status.textContent='跨层路线回放通过：'+v.coins+'枚金币，'+v.moves+'步（非最短路线保证）。'}catch(e){status.textContent='未完成：'+e.message}}
function save(data,name,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
input.oninput=()=>{epoch++;syncModels({});$('gaPlayerUpdate').disabled=$('gaPlayerReset').disabled=$('gaRigApply').disabled=$('gaRigRemove').disabled=true;$('gaRigInput').value='';$('gaPlayerStatus').textContent='请刷新绘制界面以同步玩家配置';editor.replaceChildren();clearPreview();status.textContent='场景已修改，请重新验证。'};
file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;const ticket=++epoch;try{if(!f.size||f.size>192000)throw Error('文件容量无效');const raw=await f.text();if(ticket!==epoch)return;if(raw.length>64000)throw Error('场景文本过长');set(validateVoxel(JSON.parse(raw)))}catch(e){if(ticket===epoch)status.textContent=e.message}};
layer.onchange=safelyDraw;
$('gaVoxelDraw').onclick=()=>{try{const w=draft();syncMaterials(w);syncModels(w);syncPlayer(w);draw()}catch(e){editor.replaceChildren();status.textContent=e.message}};
$('gaMatApply').onclick=()=>{try{const w=draft(),raw=Object.fromEntries(materialKeys.map(k=>[k,k==='scale'?Number($('gaMat-'+k).value):$('gaMat-'+k).value]));raw.lighting=$('gaMat-lighting').value;raw.sparks=$('gaMat-sparks').checked;if(w.materials?.texture)raw.texture=w.materials.texture;if(w.materials?.actor)raw.actor=w.materials.actor;set({...w,materials:validateVoxelMaterials(raw)});status.textContent='材质已写入场景 JSON，请选择 WebGL 试玩。'}catch(e){status.textContent=e.message}};
$('gaMatFile').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;try{draft();const texture=await prepareLocalTexture(f);if(ticket!==epoch)return;const w=draft();set({...w,materials:validateVoxelMaterials({...w.materials,texture,pattern:'image'})});status.textContent='本地贴图已写入场景，请选择 WebGL 试玩。'}catch(e){if(ticket===epoch)status.textContent=e.message}};
$('gaMatRemove').onclick=()=>{try{const w=draft();if(!w.materials?.texture){epoch++;return}const m={...w.materials};delete m.texture;if(m.pattern==='image')m.pattern='solid';set({...w,materials:validateVoxelMaterials(m)});status.textContent='已移除场景贴图。'}catch(e){status.textContent=e.message}};
$('gaActorPreset').onchange=()=>{try{if($('gaActorPreset').value)syncActor(actorPreset($('gaActorPreset').value))}catch(e){status.textContent=e.message}};
$('gaActorApply').onclick=()=>{try{const w=draft(),actor=actorAppearance(Object.fromEntries(actorKeys.map(k=>[k,$('gaActor-'+k).value])));set({...w,materials:validateVoxelMaterials({...w.materials,actor})});status.textContent='角色外观已写入场景，请选择 WebGL 试玩。'}catch(e){status.textContent=e.message}};
$('gaActorReset').onclick=()=>{try{const w=draft();if(w.materials){delete w.materials.actor}set(w);status.textContent='已恢复默认角色。'}catch(e){status.textContent=e.message}};
$('gaMatReset').onclick=()=>{try{const w=draft();const actor=w.materials?.actor;delete w.materials;if(actor)w.materials=validateVoxelMaterials({actor});set(w);status.textContent='已恢复原始材质。'}catch(e){status.textContent=e.message}};
$('gaVoxelBlank').onclick=()=>{try{if(!confirm('替换当前场景草稿？请先备份需要保留的数据。'))return;set(blankVoxel(Number($('gaVoxelWidth').value),Number($('gaVoxelHeight').value),Number($('gaVoxelLevels').value)))}catch(e){status.textContent=e.message}};
$('gaVoxelSample').onclick=()=>set(sampleVoxel);
$('gaVoxelVerify').onclick=()=>attempt(()=>{});
$('gaVoxelRender').onchange=()=>{clearPreview();status.textContent='渲染方式已切换；重新试玩，不修改场景。'};
$('gaVoxelPlay').onclick=()=>attempt(world=>{clearPreview();disposePreview=mountVoxel(preview,world,$('gaVoxelRender').value)});
addEventListener('pagehide',()=>{epoch++;clearPreview()});
$('gaVoxelJson').onclick=()=>attempt(world=>save(JSON.stringify(world,null,world.models?.length||world.playerModel?0:2),'ruoshui-voxel.json','application/json'));
$('gaVoxelHtml').onclick=()=>attempt(world=>save(standaloneVoxel(world,$('gaVoxelRender').value),'ruoshui-voxel.html','text/html;charset=utf-8'));
set(sampleVoxel);

let sceneAssets=[],assetReadEpoch=0;
let assetChannel=null;try{assetChannel=new BroadcastChannel(ASSET_DB_CHANNEL)}catch{}
async function refreshSceneAssets(){
 const ticket=++assetReadEpoch,select=$('gaSceneAsset'),message=$('gaSceneAssetStatus');select.replaceChildren();sceneAssets=[];$('gaSceneAssetApply').disabled=$('gaPlayerApply').disabled=true;
 message.textContent='正在读取本机资产库…';
 try{const {assets}=await readStoredAssets();if(ticket!==assetReadEpoch)return;
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='请选择资产版本';select.append(placeholder);
  for(const a of assets)a.versions.forEach((v,i)=>{const o=document.createElement('option');o.value=String(sceneAssets.length);o.textContent=a.name+' · '+a.kind+' · 版本 '+(i+1);sceneAssets.push({kind:a.kind,data:v.data});select.append(o)});
  message.textContent=sceneAssets.length?'选择一个版本复制到当前场景。':'暂无可复用资产。';
 }catch(e){if(ticket===assetReadEpoch)message.textContent='无法读取资产库：'+e.message}
}
$('gaSceneAsset').onchange=()=>{const value=$('gaSceneAsset').value,a=value===''?null:sceneAssets[Number(value)];$('gaSceneAssetApply').disabled=!a;$('gaPlayerApply').disabled=a?.kind!=='mesh'};
$('gaSceneAssetRefresh').onclick=refreshSceneAssets;
$('gaSceneAssetApply').onclick=()=>{try{const value=$('gaSceneAsset').value,a=value===''?null:sceneAssets[Number(value)];if(!a)throw Error('未选择资产');if(a.kind==='mesh'){placeModel(a.data);return}if(!confirm(a.kind==='materials'?'完整材质会替换当前材质及角色配置，继续？':'将所选版本复制到当前场景？'))return;set(applySceneAsset(draft(),a.kind,a.data));$('gaSceneAssetStatus').textContent='已复制到场景 JSON，原资产不受影响。'}catch(e){$('gaSceneAssetStatus').textContent=e.message}};
if(assetChannel)assetChannel.onmessage=()=>void refreshSceneAssets();addEventListener('focus',()=>void refreshSceneAssets());void refreshSceneAssets();

function modelSettings(){return {x:Number($('gaModelX').value)-1,y:Number($('gaModelY').value)-1,z:Number($('gaModelZ').value)-1,angle:Number($('gaModelAngle').value),scale:Number($('gaModelScale').value),color:$('gaModelColor').value,solid:$('gaModelSolid').checked}}
function placeModel(mesh){const w=draft(),models=validateSceneModels([...(w.models??[]),{mesh,...modelSettings()}],w.layers);set({...w,models});$('gaSceneAssetStatus').textContent='已复制轻量模型至场景，请重新验证通关路线。'}
$('gaModelList').onchange=()=>{try{const selected=$('gaModelList').value,m=selected===''?null:draft().models?.[Number(selected)];$('gaModelUpdate').disabled=$('gaModelRemove').disabled=!m;if(!m){$('gaModelSolid').checked=false;return}$('gaModelSolid').checked=m.solid===true;for(const [id,val] of [['X',m.x+1],['Y',m.y+1],['Z',m.z+1],['Angle',m.angle],['Scale',m.scale],['Color',m.color]])$('gaModel'+id).value=String(val)}catch(e){status.textContent=e.message}};
$('gaModelUpdate').onclick=()=>{try{const w=draft(),selected=$('gaModelList').value,i=Number(selected);if(selected===''||!w.models?.[i])throw Error('未选择模型');const models=w.models.map((m,j)=>j===i?{...m,...modelSettings()}:m);set({...w,models:validateSceneModels(models,w.layers)});status.textContent='模型变换已保存。'}catch(e){status.textContent=e.message}};
$('gaModelRemove').onclick=()=>{try{const w=draft(),selected=$('gaModelList').value,i=Number(selected);if(selected===''||!w.models?.[i])throw Error('未选择模型');set({...w,models:w.models.filter((_,j)=>i!==j)});status.textContent='已移除场景模型，资产库不受影响。'}catch(e){status.textContent=e.message}};

function playerSettings(){return {angle:Number($('gaPlayerAngle').value),scale:Number($('gaPlayerScale').value),color:$('gaPlayerColor').value}}
$('gaPlayerApply').onclick=()=>{try{const value=$('gaSceneAsset').value,a=value===''?null:sceneAssets[Number(value)];if(!a||a.kind!=='mesh')throw Error('请选择资产库中的轻量静态网格');const w=draft(),playerModel=validatePlayerModel({mesh:a.data,...playerSettings()});if(!confirm('替换玩家显示模型？碰撞规则及程序化角色配色不变。'))return;set({...w,playerModel})}catch(e){$('gaPlayerStatus').textContent=e.message}};
$('gaPlayerUpdate').onclick=()=>{try{const w=draft();if(!w.playerModel)throw Error('没有静态玩家模型');set({...w,playerModel:validatePlayerModel({...w.playerModel,...playerSettings()})})}catch(e){$('gaPlayerStatus').textContent=e.message}};
$('gaPlayerReset').onclick=()=>{try{const w=draft();delete w.playerModel;set(w)}catch(e){$('gaPlayerStatus').textContent=e.message}};

$('gaRigApply').onclick=()=>{try{const w=draft();if(!w.playerModel)throw Error('请先设置玩家模型');const raw=$('gaRigInput').value;if(raw.length>24000)throw Error('骨骼配置超限');set({...w,playerModel:validatePlayerModel({...w.playerModel,rig:JSON.parse(raw)})})}catch(e){$('gaPlayerStatus').textContent=e.message}};
$('gaRigRemove').onclick=()=>{try{const w=draft();if(!w.playerModel?.rig)throw Error('无骨骼配置');delete w.playerModel.rig;set(w)}catch(e){$('gaPlayerStatus').textContent=e.message}};
$('gaRigExample').onclick=()=>{try{const w=draft();if(!w.playerModel)throw Error('请先设置玩家模型');const count=w.playerModel.mesh.positions.length/3;const clip=a=>({duration:60,frames:[{tick:0,angles:[0]},{tick:30,angles:[a]},{tick:60,angles:[0]}]});$('gaRigInput').value=JSON.stringify({version:1,joints:[{parent:-1,pivot:[0,0,0],axis:'y'}],weights:Array.from({length:count},()=>[0,0,1]),clips:{idle:clip(12),walk:clip(25),jump:clip(40)}});$('gaPlayerStatus').textContent='已填入单骨骼旋转示例，请点击应用。'}catch(e){$('gaPlayerStatus').textContent=e.message}};

$('gaRigQuaternion').onclick=()=>{try{
 const w=draft();if(!w.playerModel)throw Error('请先设置玩家模型');
 const count=w.playerModel.mesh.positions.length/3,I=[0,0,0,1],q=(a,k)=>{const r=a*Math.PI/360,v=[0,0,0,Math.cos(r)];v[k]=Math.sin(r);return v},clip=(a,k)=>({duration:60,frames:[{tick:0,rotations:[I]},{tick:30,rotations:[q(a,k)]},{tick:60,rotations:[I]}]});
 $('gaRigInput').value=JSON.stringify({version:2,joints:[{parent:-1,pivot:[0,0,0]}],weights:Array.from({length:count},()=>[0,0,1]),clips:{idle:clip(12,1),walk:clip(25,2),jump:clip(40,0)}});
 $('gaPlayerStatus').textContent='已填入版本2四元数示例，请点击应用。';
}catch(e){$('gaPlayerStatus').textContent=e.message}};

$('gaSkinFile').onchange=async()=>{const f=$('gaSkinFile').files?.[0];$('gaSkinFile').value='';if(!f)return;const ticket=++epoch;
 try{if(!f.name.toLowerCase().endsWith('.glb')||!f.size||f.size>2*1024*1024)throw Error('请选择2 MiB以内的蒙皮GLB');
  $('gaPlayerStatus').textContent='正在本机验证GLB骨骼与动画…';const playerModel=await importSkinnedGLB(await f.arrayBuffer());if(ticket!==epoch)return;
  const w=draft(),next={...w,playerModel};if(JSON.stringify(next).length>64000)throw Error('导入后场景超过本机文本限额');
  if(!confirm('将校验后的GLB骨骼模型替换为当前玩家？原物理碰撞不变。')){$('gaPlayerStatus').textContent='已取消导入，原场景未改变。';return}
  set(next);$('gaPlayerStatus').textContent='已转换为本地V2骨骼，请验证场景并使用连续WebGL试玩。';
 }catch(e){if(ticket===epoch)$('gaPlayerStatus').textContent='蒙皮GLB导入失败：'+e.message}
};
