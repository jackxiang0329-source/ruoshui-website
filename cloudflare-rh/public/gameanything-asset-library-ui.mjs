import {currentMesh} from './gameanything-glb-ui.mjs';
import {ASSET_PACKAGE_LIMIT,createAsset,appendAsset,exportAsset,importAsset,validateAssetData} from './gameanything-asset-library.mjs';
import {readStoredAssets,saveStoredAssets,ASSET_DB_CHANNEL,ASSET_BACKUP_LIMIT,exportAssetBackup,importAssetBackup,mergeAssetBackup} from './gameanything-asset-db.mjs';
import {prepareLocalTexture} from './gameanything-texture.mjs';
const $=id=>document.getElementById(id),list=$('gaLibList'),version=$('gaLibVersion'),status=$('gaLibStatus');
const names={mesh:'静态模型',texture:'图片贴图',actor:'角色外观',materials:'场景材质'};
let snapshot=null,assets=[],draft=null,epoch=0,ready=false,busy=false,refreshPending=false;
let channel=null;try{channel=new BroadcastChannel(ASSET_DB_CHANNEL)}catch{}
function selected(){return assets.find(a=>a.id===list.value)}
function renderVersions(preserve=false){const a=selected(),old=preserve?version.value:'';version.replaceChildren();for(let i=0;i<(a?.versions.length??0);i++){const o=document.createElement('option');o.value=String(i);o.textContent='版本 '+(i+1)+' · '+new Date(a.versions[i].at).toLocaleString();version.append(o)}if(a)version.value=old!==''&&Number.isInteger(Number(old))&&Number(old)>=0&&Number(old)<a.versions.length?old:String(a.versions.length-1);for(const id of ['gaLibAppend','gaLibExport','gaLibDelete','gaLibData'])$(id).disabled=!ready||!a}
function renderLibrary(id){
 const previous=list.value,old=id??previous;list.replaceChildren();
 for(const a of assets){const o=document.createElement('option');o.value=a.id;o.textContent=names[a.kind]+' · '+a.name;list.append(o)}
 if(assets.some(a=>a.id===old))list.value=old;
 renderVersions(list.value===previous&&id===undefined);$('gaLibNew').disabled=!ready;$('gaLibImport').disabled=!ready;$('gaLibRefresh').disabled=busy;$('gaLibBackup').disabled=$('gaLibRestoreFile').disabled=$('gaLibRestoreMode').disabled=!ready||busy;
}
function message(){return '本机 IndexedDB 资产 '+assets.length+'/48，最多每项3个版本，库容量上限800万字符。'}
function settle(){busy=false;renderLibrary();if(refreshPending){refreshPending=false;void refresh()}}
async function refresh(){
 if(busy){refreshPending=true;return}
 busy=true;ready=false;renderLibrary();status.textContent='正在读取本机资产库…';
 try{const result=await readStoredAssets();snapshot=result.raw;assets=result.assets;ready=true;status.textContent=message()}
 catch(e){assets=[];snapshot=null;status.textContent='无法读取资产库：'+e.message+'。未覆盖已有存档；旧版 localStorage 保留。'}
 finally{settle()}
}
async function persist(next,id){
 if(!ready||busy)throw Error('请先刷新资产库');
 busy=true;ready=false;renderLibrary();
 try{const result=await saveStoredAssets(next,snapshot);snapshot=result.raw;assets=result.assets;ready=true;renderLibrary(id);status.textContent=message();try{channel?.postMessage('changed')}catch{}}
 catch(e){status.textContent=e.message+'；请刷新后重试，未确认写入。';}
 finally{settle()}
}
async function attempt(fn){try{await fn()}catch(e){status.textContent=e.message}}
function setDraft(kind,data){epoch++;draft={kind,data:validateAssetData(kind,data)};$('gaLibDraft').textContent='待保存：'+names[kind];}
function newId(){return crypto.randomUUID()}
function download(raw,name){const u=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function requireDraft(){if(!draft)throw Error('请先准备并校验素材');return draft}
$('gaLibMesh').onclick=()=>attempt(()=>{draft=null;epoch++;$('gaLibDraft').textContent='未准备素材';const mesh=currentMesh();if(!mesh)throw Error('请先载入有效静态模型');setDraft('mesh',mesh)});
$('gaLibTexture').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;draft=null;$('gaLibDraft').textContent='正在本机处理贴图';try{const texture=await prepareLocalTexture(f);if(ticket===epoch)setDraft('texture',texture)}catch(e){if(ticket===epoch){$('gaLibDraft').textContent='未准备素材';status.textContent=e.message}}};
$('gaLibJson').onclick=()=>attempt(()=>{epoch++;draft=null;$('gaLibDraft').textContent='未准备素材';const raw=$('gaLibJsonText').value;if(raw.length>16000)throw Error('配置文本超限');setDraft($('gaLibKind').value,JSON.parse(raw))});
$('gaLibNew').onclick=()=>attempt(()=>{const d=requireDraft();if(!confirm('将校验后的素材保存在本机浏览器？'))return;const a=createAsset(newId(),$('gaLibName').value,d.kind,d.data,Date.now());return persist([...assets,a],a.id)});
$('gaLibAppend').onclick=()=>attempt(()=>{const a=selected(),d=requireDraft();if(!a)throw Error('请选择资产');if(!confirm('追加新版本，保留历史版本？'))return;return persist(assets.map(v=>v.id===a.id?appendAsset(a,d.kind,d.data,Date.now()):v),a.id)});
$('gaLibDelete').onclick=()=>attempt(()=>{const a=selected();if(!a||!confirm('删除此资产及全部版本？此操作不可撤销。'))return;return persist(assets.filter(v=>v.id!==a.id))});
$('gaLibExport').onclick=()=>attempt(()=>{const a=selected();if(a)download(exportAsset(a),'ruoshui-game-asset.json')});
$('gaLibData').onclick=()=>attempt(()=>{const a=selected(),v=a?.versions[Number(version.value)];if(v)download(JSON.stringify(v.data),'ruoshui-'+a.kind+'.json')});
$('gaLibImport').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;const ticket=++epoch;try{if(!ready||!f.size||f.size>ASSET_PACKAGE_LIMIT*3)throw Error('资产包容量无效');const raw=await f.text();if(ticket!==epoch)return;const a=importAsset(raw,newId());if(!confirm('导入资产包为新资产？'))return;await persist([...assets,a],a.id)}catch(e){if(ticket===epoch)status.textContent=e.message}};
$('gaLibBackup').onclick=()=>attempt(()=>{if(!ready||busy)throw Error('请先刷新资产库');download(exportAssetBackup(assets),'ruoshui-game-assets-backup.json');status.textContent='已发起整库备份下载（含全部历史版本）。'});
$('gaLibRestoreFile').onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f||!ready||busy)return;
 const ticket=++epoch,expected=snapshot,mode=$('gaLibRestoreMode').value;
 try{
  if(!f.size||f.size>ASSET_BACKUP_LIMIT*3)throw Error('整库备份文件超限');
  const raw=await f.text();if(ticket!==epoch||!ready||busy||snapshot!==expected)throw Error('读取期间资产库已变化，请重新选择备份');
  const incoming=importAssetBackup(raw),next=mode==='replace'?incoming:mergeAssetBackup(assets,incoming);
  const prompt=mode==='replace'?'将全部 '+assets.length+' 项当前资产替换为备份中的 '+incoming.length+' 项？未备份的当前资产及历史版本将丢失。':'合并 '+incoming.length+' 项备份资产，已有完全相同的资产跳过；不会覆盖冲突资产。';
  if(!confirm(prompt))return;
  if(mode==='replace'&&!confirm('再次确认整库替换。建议先下载当前整库备份。'))return;
  await persist(next);
 }catch(e){if(ticket===epoch)status.textContent=e.message}
};
list.onchange=()=>renderVersions();$('gaLibRefresh').onclick=()=>{epoch++;refresh()};if(channel)channel.onmessage=()=>{epoch++;void refresh()};addEventListener('focus',()=>{epoch++;void refresh()});addEventListener('pagehide',()=>{epoch++;draft=null;$('gaLibDraft').textContent='未准备素材'});void refresh();
