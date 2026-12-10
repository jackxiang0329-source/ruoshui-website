import {currentMesh} from './gameanything-glb-ui.mjs';
import {ASSET_KEY,ASSET_LIMIT,parseAssetLibrary,writeAssetLibrary,createAsset,appendAsset,exportAsset,importAsset,validateAssetData} from './gameanything-asset-library.mjs';
import {prepareLocalTexture} from './gameanything-texture.mjs';
const $=id=>document.getElementById(id),list=$('gaLibList'),version=$('gaLibVersion'),status=$('gaLibStatus');
const names={mesh:'静态模型',texture:'图片贴图',actor:'角色外观',materials:'场景材质'};
let snapshot=null,assets=[],draft=null,epoch=0,ready=false;
function selected(){return assets.find(a=>a.id===list.value)}
function renderVersions(){const a=selected();version.replaceChildren();for(let i=0;i<(a?.versions.length??0);i++){const o=document.createElement('option');o.value=String(i);o.textContent='版本 '+(i+1)+' · '+new Date(a.versions[i].at).toLocaleString();version.append(o)}if(a)version.value=String(a.versions.length-1);for(const id of ['gaLibAppend','gaLibExport','gaLibDelete','gaLibData'])$(id).disabled=!ready||!a}
function refresh(){ready=false;try{snapshot=localStorage.getItem(ASSET_KEY);assets=parseAssetLibrary(snapshot);ready=true;status.textContent='本机资产 '+assets.length+'/12，最多每项3个版本，库容量上限100万字符。'}catch(e){assets=[];status.textContent='无法读取资产库：'+e.message+'。未覆盖已有存档。'}const old=list.value;list.replaceChildren();for(const a of assets){const o=document.createElement('option');o.value=a.id;o.textContent=names[a.kind]+' · '+a.name;list.append(o)}if(assets.some(a=>a.id===old))list.value=old;renderVersions();$('gaLibNew').disabled=!ready;$('gaLibImport').disabled=!ready}
function persist(next,id){if(!ready)throw Error('请先刷新资产库');writeAssetLibrary(localStorage,next,snapshot);refresh();if(id){list.value=id;renderVersions()}}
function attempt(fn){try{fn()}catch(e){status.textContent=e.message}}
function setDraft(kind,data){epoch++;draft={kind,data:validateAssetData(kind,data)};$('gaLibDraft').textContent='待保存：'+names[kind];}
function newId(){return crypto.randomUUID()}
function download(raw,name){const u=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function requireDraft(){if(!draft)throw Error('请先准备并校验素材');return draft}
$('gaLibMesh').onclick=()=>attempt(()=>{draft=null;epoch++;$('gaLibDraft').textContent='未准备素材';const mesh=currentMesh();if(!mesh)throw Error('请先载入有效静态模型');setDraft('mesh',mesh)});
$('gaLibTexture').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;draft=null;$('gaLibDraft').textContent='正在本机处理贴图';try{const texture=await prepareLocalTexture(f);if(ticket===epoch)setDraft('texture',texture)}catch(e){if(ticket===epoch){$('gaLibDraft').textContent='未准备素材';status.textContent=e.message}}};
$('gaLibJson').onclick=()=>attempt(()=>{epoch++;draft=null;$('gaLibDraft').textContent='未准备素材';const raw=$('gaLibJsonText').value;if(raw.length>16000)throw Error('配置文本超限');setDraft($('gaLibKind').value,JSON.parse(raw))});
$('gaLibNew').onclick=()=>attempt(()=>{const d=requireDraft();if(!confirm('将校验后的素材保存在本机浏览器？'))return;const a=createAsset(newId(),$('gaLibName').value,d.kind,d.data,Date.now());persist([...assets,a],a.id)});
$('gaLibAppend').onclick=()=>attempt(()=>{const a=selected(),d=requireDraft();if(!a)throw Error('请选择资产');if(!confirm('追加新版本，保留历史版本？'))return;persist(assets.map(v=>v.id===a.id?appendAsset(a,d.kind,d.data,Date.now()):v),a.id)});
$('gaLibDelete').onclick=()=>attempt(()=>{const a=selected();if(!a||!confirm('删除此资产及全部版本？此操作不可撤销。'))return;persist(assets.filter(v=>v.id!==a.id))});
$('gaLibExport').onclick=()=>attempt(()=>{const a=selected();if(a)download(exportAsset(a),'ruoshui-game-asset.json')});
$('gaLibData').onclick=()=>attempt(()=>{const a=selected(),v=a?.versions[Number(version.value)];if(v)download(JSON.stringify(v.data),'ruoshui-'+a.kind+'.json')});
$('gaLibImport').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;try{if(!ready||!f.size||f.size>ASSET_LIMIT*3)throw Error('资产包容量无效');const raw=await f.text();if(ticket!==epoch)return;const a=importAsset(raw,newId());if(!confirm('导入资产包为新资产？'))return;persist([...assets,a],a.id)}catch(e){if(ticket===epoch)status.textContent=e.message}};
list.onchange=renderVersions;$('gaLibRefresh').onclick=()=>{epoch++;refresh()};addEventListener('storage',e=>{if(e.key===ASSET_KEY||e.key===null){epoch++;refresh()}});addEventListener('pagehide',()=>{epoch++;draft=null;$('gaLibDraft').textContent='未准备素材'});refresh();
