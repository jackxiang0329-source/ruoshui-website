import {articleClipboardText,publicationReport,publicationWarnings} from './mdnice-formula.js';
import {themeHtml,validateOrigin,safeRasterData,prepareAiSnapshot,aiSnapshotMatches,buildAiRequest,parseAiCompletion,applyAiSnapshot,validatePublishedImage,mountEditorTools,fitPreviewMath,recoverySnapshot,renderDataChart,insertionSnapshot,commitInsertion,rasterAssetBytes,verifyPublicJpeg,readSyncJson} from './mdnice-core.js';
import {LIBRARY_KEY,initialLibrary,activeDocument,editDocument,checkpoint,restoreCheckpoint,addDocument,removeDocument,encodeLibrary,validateLibrary,persistLibrary,mergeBackup,DEFAULT_STYLE,normalizeStyle,savePreset,removePreset,applyPreset,mergePresets,validatePresets,validateAssets,addAsset,renameAsset,removeAsset,assetMarkdown,recoverEmergencyDraft,importMarkdownDraft} from './mdnice-library.js';
const $=id=>document.getElementById(id), source=$('source'), key='rhmath.markdown.draft.v1';
const id=()=>crypto.randomUUID();
let editorTools=null,fitFrame=0,fitWidth=-1;
let batchFormat='svg',batchRendered=null,batchSeq=0,publishEpoch=0;
let rendered=null,seq=0,timer,raw=null,library,storageError=false,conflict=false;
const status=s=>$('status').textContent=s, notice=s=>$('libraryStatus').textContent=s;
try{raw=localStorage.getItem(LIBRARY_KEY);library=raw===null?initialLibrary(id(),(localStorage.getItem(key)||'').slice(0,50000)):validateLibrary(raw)}catch{storageError=true;library=initialLibrary(id());notice('原有文章库无法读取，未覆盖原数据；请导出当前备份。')}
function scheduleMathFit(force=false){
 if(force)fitWidth=-1;
 if(fitFrame)return;
 fitFrame=requestAnimationFrame(()=>{
  fitFrame=0;const preview=$('preview'),width=preview.clientWidth;
  if(!width||width===fitWidth)return;fitWidth=width;
  const {fitted,fallback}=fitPreviewMath(preview);
  $('mathFitStatus').textContent=(fitted?'已适配 '+fitted+' 条长公式。':'')+(fallback?' '+fallback+' 条公式过宽，保留局部滚动以避免不可辨认。':'');
 });
}
function invalidateBatch(){resetPublication();batchSeq++;batchRendered=null;$('batchDownload').disabled=true;$('batchCopy').disabled=true;$('batchStatus').textContent='';}
function readStyle(){
 const candidate={accent:$('customAccent').checked?$('accent').value:'',font:Number($('font').value),line:Number($('line').value),width:Number($('width').value),css:activeDocument(library).style?.css??''};
 try{return normalizeStyle(candidate)}catch{return activeDocument(library).style||DEFAULT_STYLE}
}
function applyStyle(s){$('articleCss').value=s.css??'';$('customAccent').checked=!!s.accent;$('accent').value=s.accent||'#244b40';for(const k of ['font','line','width'])$(k).value=String(s[k])}
function fields(){return {title:$('title').value,folder:$('folder').value,body:source.value,theme:$('theme').value,style:readStyle(),publish:{profile:$('profile').value,toc:$('toc').checked}}}
function requireCommittedInput(){if(editorTools?.isComposing())throw Error('请先完成输入法组合输入')}
function capture(){requireCommittedInput();library=editDocument(library,fields())}
function persist(){
 if(storageError||conflict){$('recoveryPanel').open=true;return false;}
 try{if(localStorage.getItem(LIBRARY_KEY)!==raw){conflict=true;notice('另一窗口已更新文章库，本窗口停止自动覆盖；请备份后重新加载。');$('recoveryPanel').open=true;return false}if(raw!==null&&encodeLibrary(library)===raw)return true;const out=persistLibrary(localStorage,raw,library);library=out.next;raw=out.raw;notice('本机文章库已保存 · '+library.docs.length+' 篇');return true}catch(e){notice('未保存：'+e.message+'；请及时备份');$('recoveryPanel').open=true;return false}
}
function options(el,items,value){el.replaceChildren(...items.map(([v,t])=>new Option(t,v)));if(value!==undefined)el.value=value}
function refresh(){
 const d=activeDocument(library);
 const q=$('docQuery').value.trim().toLowerCase();
 options($('documents'),library.docs.filter(a=>a.id===d.id||!q||(a.folder+' '+a.title).toLowerCase().includes(q)).map(a=>[a.id,(a.folder?a.folder+' / ':'')+a.title]),d.id);
 const previous=$('history').value;options($('history'),d.history.map((v,i)=>[String(i),new Date(v.updated).toLocaleString()+' · '+v.title]),previous!==''&&d.history[Number(previous)]?previous:'0');
 $('restore').disabled=!d.history.length;
 refreshAssets();
 const previousPreset=$('presetSelect').value;const presets=validatePresets(library.presets);options($('presetSelect'),[['','请选择自定义主题'],...presets.map(p=>[p.id,p.name])],presets.some(p=>p.id===previousPreset)?previousPreset:'');
}
function load(){const d=activeDocument(library);source.value=d.body;$('title').value=d.title;$('folder').value=d.folder;$('theme').value=d.theme;applyStyle(d.style||DEFAULT_STYLE);$('profile').value=d.publish?.profile??'generic';$('toc').checked=d.publish?.toc??false;syncAiControls();editorTools?.refresh();refresh();update()}
async function update(){
 clearTimeout(timer);if(editorTools?.isComposing())return;invalidateBatch();const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;
 capture();refresh();const storageOK=persist();
 try{
  const {renderMarkdown}=await import('./markdown-pro.mjs');
  const {body}=renderMarkdown(source.value,{profile:$('profile').value,toc:$('toc').checked});const output=themeHtml(body,$('theme').value,readStyle());
  if(n!==seq)return;
  const doc=new DOMParser().parseFromString(output,'text/html');
  $('preview').replaceChildren(...Array.from(doc.body.childNodes).map(x=>document.importNode(x,true)));
  rendered=output;$('copy').disabled=$('html').disabled=false;scheduleMathFit(true);
  status('本机预览就绪 · '+source.value.length+' 字符'+(storageOK?'':' · 请导出备份'));
 }catch(e){if(n===seq){$('preview').replaceChildren();status('排版失败：'+e.message)}}
}
function schedule(){editorTools?.refresh();if(editorTools?.isComposing())return;syncAiControls();invalidateBatch();++seq;rendered=null;$('copy').disabled=$('html').disabled=true;capture();persist();clearTimeout(timer);timer=setTimeout(update,150)}
for(const el of [$('title'),$('folder')])el.addEventListener('input',schedule);
$('theme').addEventListener('change',schedule);
$('profile').addEventListener('change',schedule);$('toc').addEventListener('change',schedule);
function refreshAssets(){
 const old=$('assetSelect').value,assets=validateAssets(library.assets),query=$('assetQuery').value.trim().toLowerCase();
 const shown=assets.filter(a=>a.name.toLowerCase().includes(query));
 options($('assetSelect'),[['','请选择图片'],...shown.map(a=>[a.id,a.name])],shown.some(a=>a.id===old)?old:'');
 $('assetCount').textContent=assets.length+'/20 张本机素材';
 showAsset(old===$('assetSelect').value);
}
function selectedAsset(){return validateAssets(library.assets).find(a=>a.id===$('assetSelect').value)}
let shownAssetKey=null;
function showAsset(preserve=false){
 const asset=selectedAsset(),key=asset?asset.id+'\n'+asset.name:null;$('assetPreview').hidden=!asset;
 if(asset)$('assetPreview').src=asset.data;else $('assetPreview').removeAttribute('src');
 for(const id of ['assetInsert','assetRename','assetDelete','assetDownload'])$(id).disabled=!asset;
 if(preserve!==true||key!==shownAssetKey)$('assetName').value=asset?.name??'';shownAssetKey=key;imageHostControls();
}
$('assetSelect').onchange=()=>showAsset();$('assetQuery').oninput=refreshAssets;
$('assetRename').onclick=()=>{const a=selectedAsset();if(a)change(x=>renameAsset(x,a.id,$('assetName').value))};
$('assetDelete').onclick=()=>{const a=selectedAsset();if(a&&confirm('删除素材库中的图片？已插入文章的独立图片不受影响。'))change(x=>removeAsset(x,a.id))};
$('assetInsert').onclick=()=>{
 if(editorTools?.isComposing()){notice('请先完成输入法组合输入，再插入图片');return}
 const a=selectedAsset();if(!a)return;
 const from=source.selectionStart,to=source.selectionEnd,text=assetMarkdown(a);
 if(source.value.length-to+from+text.length>50000){notice('插入后正文超过5万字符');return}
 source.setRangeText(text,from,to,'end');schedule();notice('已插入素材副本');
};
$('assetDownload').onclick=()=>{
 const a=selectedAsset();if(!a)return;
 try{const {type,bytes}=rasterAssetBytes(a.data);save(bytes,'rhmath-image.'+(type==='jpeg'?'jpg':type),'image/'+type)}catch(e){notice('素材下载失败：'+e.message)}
};
async function compressRaster(file){
 let url;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)throw Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP');
  url=URL.createObjectURL(file);let image=new Image();image.src=url;
  try{await image.decode()}
  catch{
   // WebKit can reject a local blob image. Retry once with the same bounded file
   // via FileReader; do not change the MIME, pixel or output limits.
   URL.revokeObjectURL(url);url=null;
   const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('本地图片读取失败'));
    reader.onabort=()=>reject(Error('本地图片读取已取消'));
    reader.readAsDataURL(file);
   });
   if(typeof data!=='string'||data.length>6700000||!data.startsWith('data:'+file.type+';base64,'))throw Error('本地图片编码无效');
   image=new Image();image.src=data;
   try{await image.decode()}catch{throw Error('本地图片解码失败，请检查文件格式')}
  }
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>20000000)throw Error('图片尺寸超限');
  const canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('图片处理不可用');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [0.8,0.65,0.5,0.35]){const data=safeRasterData(canvas.toDataURL('image/jpeg',quality));if(data)return data}
  throw Error('压缩后仍超限，请先缩小图片');
 }finally{if(url)URL.revokeObjectURL(url)}
}
$('assetFile').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{const data=await compressRaster(f);const name=(f.name||'本地图片').slice(0,80);
  change(x=>addAsset(x,{id:id(),name,data}));
 }catch(err){notice('素材导入失败：'+err.message)}finally{e.target.value=''}
};
$('localImage').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  const snapshot=insertionSnapshot(library.active,source,seq,editorTools?.isComposing());
  const data=await compressRaster(file);
  commitInsertion(snapshot,library.active,source,seq,'\n![本地图片]('+data+')\n',editorTools?.isComposing());schedule();
 }catch(err){status('图片插入失败：'+err.message)}finally{e.target.value=''}
};

for(const k of ['customAccent','accent','font','line','width'])$(k).addEventListener('change',()=>{const draft=$('articleCss').value;applyStyle(readStyle());$('articleCss').value=draft;schedule()});
$('applyCss').onclick=()=>{
 try{requireCommittedInput();const custom=normalizeStyle({...readStyle(),css:$('articleCss').value});library=editDocument(library,{...fields(),style:custom});applyStyle(custom);$('cssStatus').textContent='正文 CSS 已应用';schedule()}
 catch(e){$('cssStatus').textContent='CSS 未应用：'+e.message}
};
$('resetStyle').onclick=()=>{if(editorTools?.isComposing()){notice('请先完成输入法组合输入');return}library=editDocument(library,{...fields(),style:DEFAULT_STYLE});applyStyle(DEFAULT_STYLE);schedule()};
$('docQuery').oninput=refresh;
$('presetSave').onclick=()=>{
 const name=$('presetName').value.trim();
 if(!name){notice('请输入主题名称');return}
 const existing=validatePresets(library.presets).find(p=>p.name===name);
 if(existing&&!confirm('更新同名主题？已应用到其他文章的样式不变。'))return;
 change(x=>savePreset(x,{id:existing?.id??id(),name,theme:$('theme').value,style:readStyle()}));
};
$('presetSelect').onchange=()=>{const p=validatePresets(library.presets).find(p=>p.id===$('presetSelect').value);if(p)$('presetName').value=p.name};
$('presetApply').onclick=()=>{if($('presetSelect').value)change(x=>applyPreset(checkpoint(x),$('presetSelect').value))};
$('presetDelete').onclick=()=>{if($('presetSelect').value&&confirm('删除主题？不影响已排版文章。'))change(x=>removePreset(x,$('presetSelect').value))};
$('presetExport').onclick=()=>save(JSON.stringify({version:1,presets:validatePresets(library.presets)}),'rhmath-themes.json','application/json');
$('presetImport').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  if(f.size>900000)throw Error('主题文件超限');
  const payload=JSON.parse(await f.text());if(payload.version!==1)throw Error('主题文件版本不支持');
  const result=mergePresets(library.presets,payload.presets,id);
  if(!result.added){notice('没有新增主题');return}
  if(confirm('合并 '+result.added+' 个主题？保留现有主题。'))change(x=>({...x,presets:result.presets}));
 }catch(err){notice('主题导入失败：'+err.message)}finally{e.target.value=''}
};
for(const [button,mode] of [['viewBoth','both'],['viewEdit','edit'],['viewPreview','preview']])$(button).onclick=()=>{ $('columns').dataset.mode=mode;for(const key of ['viewBoth','viewEdit','viewPreview'])$(key).setAttribute('aria-pressed',String(key===button));scheduleMathFit(true) };

window.addEventListener('storage',e=>{if(e.key===LIBRARY_KEY&&e.newValue!==raw){conflict=true;$('recoveryPanel').open=true;notice('另一窗口已更新文章库，本窗口停止自动覆盖；请备份后重新加载。')}});
function change(fn){if(editorTools?.isComposing()){notice('请先完成输入法组合输入，再执行文章操作');return false}clearTimeout(timer);try{capture();const next=fn(library);encodeLibrary(next);library=next;load();return true}catch(e){update();notice(e.message);return false}}
$('documents').onchange=()=>{const target=$('documents').value;if(!change(x=>({...x,active:target})))$('documents').value=library.active};
$('newDoc').onclick=()=>change(x=>addDocument(x,id()));
$('deleteDoc').onclick=()=>{if(confirm('删除当前文章及其历史版本？'))change(x=>removeDocument(x,x.active,id()))};
$('checkpoint').onclick=()=>change(checkpoint);
$('restore').onclick=()=>change(x=>restoreCheckpoint(x,Number($('history').value)));
$('file').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  if(f.size>200000)throw Error('文件超限');
  if(editorTools?.isComposing())throw Error('请先完成输入法输入');
  const docId=library.active,original=source.value,n=seq;
  const t=await f.text();
  if(n!==seq||docId!==library.active||source.value!==original||editorTools?.isComposing())throw Error('编辑内容已变化，请重新导入');
  if(t.length>50000)throw Error('正文超过5万字符');
  if(t===original){status('导入内容与当前正文相同');return}
  if(original.trim()&&!confirm('导入将替换当前正文，原稿会保存为历史版本（最多5个）。继续？'))return;
  if(!change(x=>importMarkdownDraft(x,t)))throw Error('无法保留原稿或容量不足');
  status('已导入 Markdown；可通过历史版本找回原稿。请核对保存状态。');
 }catch(err){status('导入失败，保留当前草稿：'+err.message)}finally{e.target.value=''}
});
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('backupFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>6000000)throw Error('备份文件超限');
  const imported=await file.text();capture();
  const result=mergeBackup(library,imported,id);
  if(!result.added&&!result.presetsAdded&&!result.assetsAdded){notice('没有新增文章、主题或素材（完全相同的备份已跳过）');return}
  if(!confirm('合并 '+result.added+' 篇文章及 '+result.presetsAdded+' 个主题及 '+result.assetsAdded+' 张图片？保留现有资料，冲突另存。'))return;
  change(()=>result.next);
 }catch(e){notice('备份导入失败：'+e.message)}finally{e.target.value=''}
};
$('backup').onclick=()=>{try{capture();save(encodeLibrary(library),'rhmath-markdown-library.json','application/json')}catch(e){notice(e.message);$('recoveryPanel').open=true}};
const recoveryStatus=t=>$('recoveryStatus').textContent=t;
$('recoveryDraft').onclick=()=>{
 try{
  const reason=conflict?'storage-conflict':storageError?'storage-error':'manual';
  save(recoverySnapshot(library,fields(),reason),'rhmath-mdnice-emergency.json','application/json');
  recoveryStatus('已请求下载当前应急快照；请确认文件已保存。');
 }catch(e){recoveryStatus('应急快照失败：'+e.message+'；请直接导出 Markdown。')}
};
$('recoveryRaw').onclick=()=>{
 try{
  const original=localStorage.getItem(LIBRARY_KEY);
  if(original===null){recoveryStatus('没有原始文章库记录。');return}
  save(original,'rhmath-mdnice-original-storage.txt','text/plain;charset=utf-8');recoveryStatus('已请求下载原始存储，不改变其内容。');
 }catch(e){recoveryStatus('无法读取原始存储：'+e.message)}
};
$('recoveryImport').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  if(f.size>24000000)throw Error('应急快照文件超限');
  if(storageError||conflict)throw Error('当前存储异常，请先下载原始数据及应急快照，使用健康的文章库再恢复');
  const text=await f.text();
  if(storageError||conflict||editorTools?.isComposing())throw Error('当前编辑或存储状态不允许恢复');
  capture();
  const restored=recoverEmergencyDraft(library,text,id());
  if(!confirm('将快照中的当前草稿另存为新文章？不会覆盖已有文章或恢复快照内其他记录。'))return;
  if(!change(()=>restored))throw Error('恢复失败');
  if(persist())recoveryStatus('草稿已另存为新文章并保存；原有文章不受影响。');
  else recoveryStatus('草稿已在内存中另存；本机未成功保存，请下载应急快照。');
 }catch(err){recoveryStatus('恢复失败：'+err.message)}finally{e.target.value=''}
};
$('recoveryReload').onclick=()=>{
 if(confirm('确认已下载并核对当前应急快照及原始存储？重新加载可能丢失本窗口未保存编辑。'))location.reload();
};
for(const link of document.querySelectorAll('#workbenchNav a')){
 link.addEventListener('click',()=>{
  const target=$(link.getAttribute('href').slice(1));if(!target)return;
  if(target.tagName==='DETAILS')target.open=true;
  if(target.id==='editPanel'&&$('columns').dataset.mode==='preview')$('viewBoth').click();
  if(target.id==='previewPanel'&&$('columns').dataset.mode==='edit')$('viewBoth').click();
 });
}
let projectBusy=false,projectSnapshot=null;
const projectStatus=t=>$('projectStatus').textContent=t;
async function withProjects(action){
 if(projectBusy)return;
 projectBusy=true;$('projectRefresh').disabled=true;$('projectRegister').disabled=true;
 let db;
 try{
  const store=await import('../research-project-store.mjs');db=await store.openProjects();
  await action(store,db);
 }catch(e){projectStatus('项目操作失败：'+e.message)}
 finally{if(db)db.close();projectBusy=false;$('projectRefresh').disabled=false;$('projectRegister').disabled=!$('projectSelect').value}
}
$('projectRefresh').onclick=()=>withProjects(async(store,db)=>{
 const projects=await store.listProjects(db),old=$('projectSelect').value;
 options($('projectSelect'),[['','请选择本机科研项目'],...projects.map(p=>[p.id,p.title+' · v'+p.revision])],projects.some(p=>p.id===old)?old:'');
 projectStatus(projects.length?'已读取 '+projects.length+' 个本机项目。':'没有本机项目，请先到科研项目中心创建。');
});
$('projectSelect').onchange=()=>{$('projectRegister').disabled=projectBusy||!$('projectSelect').value};
$('projectRegister').onclick=()=>{
 const target=$('projectSelect').value,body=source.value,docId=library.active;
 if(!target||!body.trim()){projectStatus('请选择项目并填写正文');return}
 if(!confirm('将当前 Markdown 快照登记到选中的本机科研项目？项目仅保存名称、字节数和 SHA-256 摘要，不保存正文。'))return;
 const safeId=docId.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,32)||'article';
 const name='rhmath-'+safeId+'.md';
 const file=new File([body],name,{type:'text/markdown;charset=utf-8'});
 withProjects(async(store,db)=>{
  const core=await import('../research-project-core.mjs'),project=await store.getProject(db,target);
  if(!project)throw Error('项目不存在，请刷新');
  // This integration baseline supports the single-file CAS command.
  const reference=await core.fileReference(file);
  const existing=project.files.find(item=>item.sha256===reference.sha256);
  if(existing&&existing.bytes!==reference.bytes)throw Error('同摘要的字节数冲突');
  if(!existing){
   const command={type:'add-file',file:reference};
   core.changeProject(project,project.revision,command);
   await store.commitProject(db,project.id,project.revision,command);
  }
  projectSnapshot={body,name:existing?.name||name};$('projectSnapshot').disabled=false;
  projectStatus((!existing?'已登记快照摘要':'相同快照已登记，无需重复添加')+'；请下载并保管对应原件。'+(source.value!==body||library.active!==docId?' 当前编辑内容已变化，登记的是点击时快照。':''));
 });
};
$('projectSnapshot').onclick=()=>{if(projectSnapshot)save(projectSnapshot.body,projectSnapshot.name,'text/markdown;charset=utf-8')};

let aiReady=false,aiChecking=false,aiActive=null,aiDraft=null,aiResult=null;
const aiStatus=t=>$('aiStatus').textContent=t;
const aiTokenValid=t=>/^rhmath-pilot-[A-Za-z0-9_-]{32,128}$/.test(t);
function syncAiControls(){
 const fresh=aiSnapshotMatches(aiDraft,library.active,source.value);
 if(!fresh)$('aiConsent').checked=false;
 const busy=!!aiActive||aiChecking;
 for(const id of ['aiPrepare','aiScope','aiMode','aiOperation','aiToken','aiConsent'])$(id).disabled=busy;
 $('aiCheck').disabled=busy;
 $('aiSend').disabled=busy||!aiReady||!fresh||!$('aiConsent').checked||!aiTokenValid($('aiToken').value);
 $('aiCancel').disabled=!aiActive;
 $('aiApply').disabled=busy||!fresh||!aiResult?.complete;
 $('aiDownload').disabled=!aiResult;
 $('aiFresh').textContent=aiDraft?(fresh?'快照与当前正文一致。':'原文已变化，旧快照不可发送或应用。'):'尚未准备正文快照。';
}
$('aiCheck').onclick=async()=>{
 if(aiChecking||aiActive)return;
 aiChecking=true;aiReady=false;syncAiControls();aiStatus('正在检查配置，不调用模型。');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const r=await fetch('/api/ai/v1/status',{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,referrerPolicy:'no-referrer'});
  const data=await r.json();aiReady=r.ok&&data.configured===true;
  aiStatus(aiReady?'托管服务已配置；实际模型尚未验证。':'托管服务尚未启用。');
 }catch{aiStatus('无法检查托管服务配置。')}finally{clearTimeout(timeout);aiChecking=false;syncAiControls()}
};
$('aiPrepare').onclick=()=>{
 if(aiActive||aiChecking)return;
 aiDraft=null;aiResult=null;$('aiConsent').checked=false;$('aiAnswer').textContent='';$('aiReceipt').textContent='';
 try{
  aiDraft=prepareAiSnapshot(library.active,source.value,source.selectionStart,source.selectionEnd,$('aiScope').value);
  $('aiPayload').textContent=aiDraft.text;
  aiStatus('请核对将要发送的正文快照及编辑任务，再勾选同意。');
 }catch(e){$('aiPayload').textContent='';aiStatus(e.message)}
 syncAiControls();
};
for(const id of ['aiScope','aiMode','aiOperation'])$(id).addEventListener('change',()=>{
 $('aiConsent').checked=false;
 aiResult=null;$('aiAnswer').textContent='';$('aiReceipt').textContent='';
 if(id==='aiScope'){aiDraft=null;$('aiPayload').textContent=''}
 syncAiControls();
});
$('aiToken').oninput=()=>{$('aiConsent').checked=false;syncAiControls()};
$('aiConsent').onchange=syncAiControls;
$('aiCancel').onclick=()=>aiActive?.abort();
$('aiClear').onclick=()=>{
 aiActive?.abort();aiDraft=null;aiResult=null;$('aiToken').value='';$('aiConsent').checked=false;
 for(const id of ['aiPayload','aiAnswer','aiReceipt'])$(id).textContent='';
 aiStatus('已清空本机 AI 会话；不撤销已发出的服务请求。');syncAiControls();
};
$('aiSend').onclick=async()=>{
 if(aiActive||aiChecking||!aiReady||!$('aiConsent').checked||!aiTokenValid($('aiToken').value)||!aiSnapshotMatches(aiDraft,library.active,source.value))return;
 const draft=aiDraft,token=$('aiToken').value;let request;
 try{request=buildAiRequest(draft,$('aiOperation').value,$('aiMode').value)}catch(e){aiStatus(e.message);return}
 const controller=new AbortController();aiActive=controller;aiResult=null;$('aiConsent').checked=false;$('aiAnswer').textContent='';$('aiReceipt').textContent='';
 syncAiControls();aiStatus('正在调用 RHMath 托管 AI；不会自动重试。');
 const timeout=setTimeout(()=>controller.abort(),90000);
 try{
  const r=await fetch('/api/ai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(request),signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
  const v=await r.json();controller.signal.throwIfAborted();
  if(!r.ok){const errors={pilot_disabled:'试运行未启用',unauthorized:'访问令牌无效',pilot_rate_limit:'请求过于频繁',daily_budget_exhausted:'今日预算用尽（UTC）',budget_unavailable:'预算服务不可用',upstream_unavailable:'模型暂不可用',invalid_or_oversized_text_request:'输入超限或格式不支持',unverified_completion:'未获得完整回复'};throw Error(errors[v?.error?.code]||'服务请求失败（HTTP '+r.status+'）')}
  if(aiDraft!==draft)return;
  aiResult=parseAiCompletion(v);$('aiAnswer').textContent=aiResult.text;
  $('aiReceipt').textContent='请求模式：'+request.model+' · 实际路由：'+aiResult.model+(aiResult.fallback?'（发生切换）':'')+(aiResult.complete?' · 完整结束':' · 输出已截断，不可应用');
  aiStatus('已收到建议；内容未独立核验，原稿未修改。');
 }catch(e){if(aiDraft===draft)aiStatus(controller.signal.aborted?'已停止接收或超时；不自动重试，不保证云端停止计费。':(e?.message||'请求失败'))}
 finally{clearTimeout(timeout);if(aiActive===controller){aiActive=null;syncAiControls()}}
};
$('aiApply').onclick=()=>{
 try{
  const body=applyAiSnapshot(aiDraft,aiResult,library.active,source.value);
  if(!confirm('将建议替换到原选定范围？应用前保存当前原稿历史版本。'))return;
  if(!change(x=>editDocument(checkpoint(x),{...fields(),body})))throw Error('无法保存应用前版本或文章容量超限，保留原稿与建议');
  aiDraft=null;aiResult=null;$('aiPayload').textContent='';$('aiConsent').checked=false;aiStatus('建议已应用到当前文章；请检查保存状态与历史版本。');syncAiControls();
 }catch(e){aiStatus(e.message)}
};
$('aiDownload').onclick=()=>{if(aiResult)save(aiResult.text,'rhmath-ai-suggestion.md','text/markdown;charset=utf-8')};
window.addEventListener('pagehide',()=>{aiActive?.abort();$('aiToken').value='';$('aiConsent').checked=false});


let syncReady=false,syncBusy=false,syncVersion=null,syncController=null;
const syncToken=()=> $('syncToken').value;
const syncStatus=t=>$('syncStatus').textContent=t;
function syncControls(){
 const valid=/^rhmath-sync-[A-Za-z0-9_-]{43,128}$/.test(syncToken());
 for(const k of ['syncToken','syncCheck'])$(k).disabled=syncBusy;
 $('syncRead').disabled=syncBusy||!syncReady||!valid;
 $('syncPush').disabled=syncBusy||!syncReady||!valid||syncVersion===null;
 $('syncCancel').disabled=!syncBusy;
}
function resetSync(){syncVersion=null;syncControls()}
$('syncToken').oninput=resetSync;
$('syncClear').onclick=()=>{syncController?.abort();$('syncToken').value='';resetSync();syncStatus('已清除本机同步令牌与远端版本。')};
$('syncCancel').onclick=()=>syncController?.abort();
async function withSync(fn){
 if(syncBusy)return;syncBusy=true;const controller=new AbortController();syncController=controller;syncControls();
 const timeout=setTimeout(()=>controller.abort(),30000);
 try{await fn(controller.signal)}catch(e){syncVersion=null;syncStatus(controller.signal.aborted?'已取消或超时；远端写入结果可能未知，请重新读取。':'同步失败：'+e.message)}
 finally{clearTimeout(timeout);syncController=null;syncBusy=false;syncControls()}
}
const syncFetch=(path,signal,options={})=>fetch('/api/mdnice/v1/'+path,{...options,signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
$('syncCheck').onclick=()=>withSync(async signal=>{
 syncReady=false;syncVersion=null;
 const r=await syncFetch('status',signal),v=await readSyncJson(r,signal,4096);signal.throwIfAborted();
 syncReady=r.ok&&v.configured===true&&v.scope==='single-private-workspace';
 syncStatus(syncReady?'私有工作区已配置；请先读取远端。':'私有同步未启用。');
});
$('syncRead').onclick=()=>withSync(async signal=>{
 syncVersion=null;const token=syncToken();
 const r=await syncFetch('library',signal,{headers:{Authorization:'Bearer '+token}});
 if(r.status===404){const v=await readSyncJson(r,signal,4096);signal.throwIfAborted();if(v?.error!=='no_snapshot'||token!==syncToken())throw Error('无法确认远端为空');syncVersion='new';syncStatus('远端尚无快照，可选择首次上传。');return}
 if(!r.ok)throw Error('读取失败（HTTP '+r.status+'）');
 const etag=r.headers.get('ETag');if(!/^"[A-Za-z0-9_-]{1,128}"$/.test(etag||''))throw Error('远端版本无效');
 const remote=await readSyncJson(r,signal);signal.throwIfAborted();
 if(token!==syncToken())throw Error('同步令牌已变化');
 capture();const result=mergeBackup(library,JSON.stringify(remote),id);
 if(result.added||result.presetsAdded||result.assetsAdded){
  if(!confirm('将远端快照无损合并到本机？新增 '+result.added+' 篇文章、'+result.presetsAdded+' 个主题、'+result.assetsAdded+' 张图片；同编号不同内容另存。')){syncStatus('已取消合并，不允许覆盖远端。');return}
  if(!change(()=>result.next))throw Error('合并失败，保留原有数据');
  if(!persist())throw Error('本机未成功保存，请先备份，不上传');
 }
 syncVersion=etag;syncStatus('远端已核对并合并；可选择上传当前文章库。');
});
$('syncPush').onclick=()=>{
 if(syncVersion===null||!syncReady||syncBusy)return;
 let raw;
 try{capture();if(!persist())throw Error('本机未保存，请先导出备份');raw=encodeLibrary(library);if(new TextEncoder().encode(raw).byteLength>4*1024*1024)throw Error('云端快照不得超过 4 MiB；请导出本机备份或减少素材。')}catch(e){syncStatus(e.message);return}
 if(!confirm('上传整个本机文章库快照（包含正文、历史、主题、内嵌图片及素材）至 RHMath 私有工作区？云端为服务端存储，不是端到端加密。'))return;
 const version=syncVersion,token=syncToken();
 withSync(async signal=>{
  const r=await syncFetch('library',signal,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(version==='new'?{'If-None-Match':'*'}:{'If-Match':version})},body:raw});
  signal.throwIfAborted();
  if(r.status===412){syncVersion=null;syncStatus('远端已被其他设备更新；本次写入结果无法确认，请重新读取并合并。');return}
  if(!r.ok)throw Error('上传结果未确认（HTTP '+r.status+'）；请重新读取远端');
  const ack=await readSyncJson(r,signal,4096);signal.throwIfAborted();
  if(r.status!==200||ack?.ok!==true||token!==syncToken())throw Error('上传回执无效，请重新读取远端');
  const etag=r.headers.get('ETag');if(!/^"[A-Za-z0-9_-]{1,128}"$/.test(etag||''))throw Error('远端版本无效');
  syncVersion=etag;syncStatus('已上传点击时的私有快照；后续编辑不会自动上传。');
 });
};
window.addEventListener('pagehide',()=>{syncController?.abort();$('syncToken').value=''});


let imageHostReady=false,imageHostBusy=false,imageHostAbort=null;
const imageHostStatus=t=>$('imageHostStatus').textContent=t;
function imageHostControls(){
 const tokenOK=/^rhmath-sync-[A-Za-z0-9_-]{43,128}$/.test($('imageHostToken').value),valid=imageHostReady&&!imageHostBusy&&tokenOK;
 for(const k of ['imageHostCheck','imageHostToken','imageHostSlot'])$(k).disabled=imageHostBusy;
 $('imageHostLookup').disabled=!valid;$('imageHostPublish').disabled=!valid||!selectedAsset()?.data.startsWith('data:image/jpeg;base64,');
 $('imageHostCancel').disabled=!imageHostBusy;
}
function showPublishedUrl(url){$('imageHostUrl').value=url||''}
$('imageHostToken').oninput=()=>{showPublishedUrl('');imageHostControls()};
$('imageHostSlot').onchange=()=>showPublishedUrl('');
$('imageHostClear').onclick=()=>{imageHostAbort?.abort();$('imageHostToken').value='';showPublishedUrl('');imageHostControls();imageHostStatus('已清除访问令牌；不会撤销已公开的图片。')};
$('imageHostCancel').onclick=()=>imageHostAbort?.abort();
async function withImageHost(fn){
 if(imageHostBusy)return;imageHostBusy=true;const controller=new AbortController();imageHostAbort=controller;imageHostControls();
 const timeout=setTimeout(()=>controller.abort(),30000);
 try{await fn(controller.signal)}catch(e){imageHostStatus(controller.signal.aborted?'请求已取消或超时；若已发布，请查询对应位置。':'图床操作失败：'+e.message)}
 finally{clearTimeout(timeout);imageHostBusy=false;imageHostAbort=null;imageHostControls()}
}
const hostFetch=(path,signal,options={})=>fetch('/api/mdnice/v1/images/'+path,{...options,signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
$('imageHostCheck').onclick=()=>withImageHost(async signal=>{
 imageHostReady=false;showPublishedUrl('');
 const r=await hostFetch('status',signal),v=await r.json();signal.throwIfAborted();
 imageHostReady=r.ok&&v.configured===true&&v.slots===20&&v.maxBytes===27000;
 imageHostStatus(imageHostReady?'图床已配置；仅明确发布的 JPEG 会成为公开链接。':'公开图床未启用。');
});
$('imageHostLookup').onclick=()=>withImageHost(async signal=>{
 const slot=Number($('imageHostSlot').value);showPublishedUrl('');
 const r=await hostFetch(String(slot),signal,{headers:{Authorization:'Bearer '+$('imageHostToken').value}});
 if(r.status===404){imageHostStatus('该位置尚无图片。');return}
 if(!r.ok)throw Error('HTTP '+r.status);
 const data=await r.json();signal.throwIfAborted();showPublishedUrl(validatePublishedImage(data,location.origin,slot));imageHostStatus('已读取公开图片链接。');
});
$('imageHostPublish').onclick=()=>{
 const asset=selectedAsset(),slot=Number($('imageHostSlot').value),token=$('imageHostToken').value;
 if(!imageHostReady||imageHostBusy||!asset?.data.startsWith('data:image/jpeg;base64,')||!Number.isInteger(slot)||slot<1||slot>20)return;
 if(!confirm('公开发布图片「'+asset.name+'」到位置 '+slot+'？任何持有链接的人都可以访问，第三方可能保存副本；不会上传文章正文。已占用的位置不可覆盖。'))return;
 withImageHost(async signal=>{
  showPublishedUrl('');
  const bytes=await verifyPublicJpeg(asset.data,signal);
  signal.throwIfAborted();
  if(token!==$('imageHostToken').value||slot!==Number($('imageHostSlot').value))throw Error('发布配置已变化，请重新确认');
  const r=await hostFetch(String(slot),signal,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/jpeg','If-None-Match':'*'},body:bytes});
  signal.throwIfAborted();
  if(r.status===412){imageHostStatus('位置已被占用，未覆盖原图。请选择空位置或查询旧链接。');return}
  if(!r.ok)throw Error('HTTP '+r.status);
  const data=await r.json();signal.throwIfAborted();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  signal.throwIfAborted();if(data.sha256!==hash)throw Error('返回图片摘要不匹配');
  showPublishedUrl(validatePublishedImage(data,location.origin,slot));imageHostStatus('图片已公开发布。素材：「'+asset.name+'」。复制链接后可在目标平台使用；主站仍不会自动加载外部图片。');
 });
};
$('imageHostCopy').onclick=async()=>{const url=$('imageHostUrl').value;if(!url)return;try{await navigator.clipboard.writeText(url);imageHostStatus('已复制公开链接。')}catch{$('imageHostUrl').select();imageHostStatus('剪贴板不可用，请手动复制。')}};
window.addEventListener('pagehide',()=>{imageHostAbort?.abort();$('imageHostToken').value=''});

function resetPublication(){
 publishEpoch++;
 $('publishSummary').textContent='';$('publishWarnings').replaceChildren();$('manualCopyText').value='';$('manualCopyText').hidden=true;
}
function publicationSnapshot(){
 const html=$('publishVersion').value==='batch'?batchRendered:rendered;
 if(!html)throw Error('该版本尚未生成，请先完成预览或公式转换');
 return html;
}
$('publishVersion').onchange=resetPublication;
$('publishCheck').onclick=()=>{
 resetPublication();
 try{
  const report=publicationReport(publicationSnapshot());
  $('publishSummary').textContent='HTML '+Math.ceil(report.bytes/1024)+' KiB · 原始公式 '+report.formulas+' · 位图 '+report.raster+' · SVG '+report.svg+' · 表格 '+report.tables+' · 链接 '+report.links;
  for(const warning of publicationWarnings(report,$('profile').value)){
   const li=document.createElement('li');li.textContent=warning;$('publishWarnings').append(li);
  }
 }catch(e){$('publishSummary').textContent=e.message}
};
$('publishPlain').onclick=async()=>{
 try{
  const html=publicationSnapshot(),text=articleClipboardText(html),epoch=++publishEpoch;
  try{await navigator.clipboard.writeText(text);if(epoch!==publishEpoch)return;$('publishSummary').textContent='已复制纯文本；不包含富文本样式。'}
  catch{if(epoch!==publishEpoch||html!==($('publishVersion').value==='batch'?batchRendered:rendered))return;
   const field=$('manualCopyText');field.value=text;field.hidden=false;field.focus();field.select();$('publishSummary').textContent='系统剪贴板不可用，请手动复制已选中的纯文本。';
  }
 }catch(e){$('publishSummary').textContent=e.message}
};
$('publishManual').onclick=()=>{
 publishEpoch++;
 try{const field=$('manualCopyText');field.value=articleClipboardText(publicationSnapshot());field.hidden=false;field.focus();field.select();$('publishSummary').textContent='已选择纯文本，请使用设备复制菜单。'}
 catch(e){$('publishSummary').textContent=e.message}
};
$('md').onclick=()=>save(source.value,'rhmath-article.md','text/markdown;charset=utf-8');
$('html').onclick=()=>{if(rendered!==null)save(rendered,'rhmath-article.html','text/html;charset=utf-8')};
$('copy').onclick=async()=>{if(rendered===null)return;const snapshot=rendered,n=seq;try{const doc=new DOMParser().parseFromString(snapshot,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([articleClipboardText(snapshot)],{type:'text/plain'})})]);if(n!==seq)return;status('已复制富文本；请在目标平台核对')}catch{if(n!==seq)return;status('富文本剪贴板不可用，请导出 HTML，或打开发布检查手动复制纯文本');$('publicationPanel').open=true}};
let formulaResult=null,formulaUrl=null,formulaSeq=0;
function invalidateFormula(){
 formulaSeq++;formulaResult=null;$('formulaDownload').disabled=true;$('formulaPng').disabled=true;
 if(formulaUrl)URL.revokeObjectURL(formulaUrl);formulaUrl=null;
 $('formulaPreview').removeAttribute('src');$('formulaPreview').hidden=true;
}
$('formulaSource').oninput=invalidateFormula;
$('formulaSelection').onclick=()=>{
 const selection=source.value.slice(source.selectionStart,source.selectionEnd).trim();
 if(!selection||selection.length>2000){$('formulaStatus').textContent='请先在正文中选取一条公式';return}
 $('formulaSource').value=selection.replace(/^\$\$([\s\S]+)\$\$$/,'$1').replace(/^\$([\s\S]+)\$$/,'$1');
 invalidateFormula();
};
$('formulaRun').onclick=async()=>{
 if($('formulaRun').disabled)return;
 $('formulaRun').disabled=true;
 invalidateFormula();const n=formulaSeq,tex=$('formulaSource').value;$('formulaStatus').textContent='正在生成本机 SVG…';
 try{
  const {renderFormulaSvg}=await import('./mdnice-formula.js');
  const svg=await renderFormulaSvg(tex);
  if(n!==formulaSeq)return;
  formulaResult=svg;formulaUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  $('formulaPreview').src=formulaUrl;$('formulaPreview').hidden=false;$('formulaDownload').disabled=false;$('formulaPng').disabled=false;
  $('formulaStatus').textContent='矢量公式已生成；可下载 SVG，目标平台支持情况需核对。';
 }catch(e){if(n===formulaSeq)$('formulaStatus').textContent='公式生成失败：'+e.message}
 finally{$('formulaRun').disabled=false}
};
$('batchFormat').onchange=invalidateBatch;
$('batchCancel').onclick=()=>{if($('batchRun').disabled){invalidateBatch();$('batchCancel').disabled=true;$('batchStatus').textContent='已取消；等待当前公式结束，不保留部分结果。'}};
$('batchRun').onclick=async()=>{
 if($('batchRun').disabled)return;
 if(rendered===null){$('batchStatus').textContent='请先等待文章预览完成';return}
 invalidateBatch();$('batchRun').disabled=true;$('batchCancel').disabled=false;const n=batchSeq,html=rendered,format=$('batchFormat').value;
 $('batchStatus').textContent='准备转换公式…';
 try{
  const {articleFormulaSvg}=await import('./mdnice-formula.js');
  const result=await articleFormulaSvg(html,{format,isCurrent:()=>n===batchSeq,onProgress:(done,total)=>{if(n!==batchSeq)return;$('batchStatus').textContent='公式转换 '+done+'/'+total}});
  if(n!==batchSeq)return;
  batchRendered=result.html;batchFormat=result.format;resetPublication();$('batchDownload').disabled=false;$('batchCopy').disabled=false;$('batchStatus').textContent='已转换 '+result.count+' 条公式，可独立导出；不会修改原文。';
 }catch(e){if(n===batchSeq)$('batchStatus').textContent='转换失败：'+e.message}
 finally{$('batchRun').disabled=false;$('batchCancel').disabled=true}
};
$('batchDownload').onclick=()=>{if(batchRendered)save(batchRendered,'rhmath-article-'+batchFormat+'.html','text/html;charset=utf-8')};
$('batchCopy').onclick=async()=>{
 if(!batchRendered)return;const snapshot=batchRendered,n=batchSeq;try{const doc=new DOMParser().parseFromString(snapshot,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([articleClipboardText(snapshot)],{type:'text/plain'})})]);if(n!==batchSeq)return;$('batchStatus').textContent='已复制公式图片富文本；目标平台可能拒绝内嵌图片，请实际核对。'}catch{if(n!==batchSeq)return;$('batchStatus').textContent='剪贴板不可用，请下载公式图片 HTML。'}
};
$('formulaDownload').onclick=()=>{if(formulaResult)save(formulaResult,'rhmath-formula.svg','image/svg+xml')};
$('formulaPng').onclick=async()=>{
 const svg=formulaResult,n=formulaSeq;if(!svg)return;$('formulaPng').disabled=true;
 try{const {formulaPng}=await import('./mdnice-formula.js');const data=await formulaPng(svg);if(n!==formulaSeq)return;
 const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0));save(bytes,'rhmath-formula.png','image/png');$('formulaStatus').textContent='已请求下载 PNG；请核对实际文件。';
 }catch(e){if(n===formulaSeq)$('formulaStatus').textContent='PNG 生成失败：'+e.message}
 finally{if(n===formulaSeq)$('formulaPng').disabled=!formulaResult}
};
let diagramResult=null,diagramUrl=null,diagramSeq=0,diagramKind='flowchart';
function invalidateDiagram(){
 diagramSeq++;diagramResult=null;$('diagramDownload').disabled=true;$('diagramInsert').disabled=true;
 diagramUrl=null; // Local data URI: no object URL to revoke.
 $('diagramPreview').removeAttribute('src');$('diagramPreview').hidden=true;$('diagramStatus').textContent='';
}
$('diagramSource').oninput=invalidateDiagram;
$('diagramExample').onchange=()=>{const kind=$('diagramExample').value;if(kind==='sequence')$('diagramSource').value='sequenceDiagram\nparticipant A as 用户\nparticipant B as 服务\nA->>B: 提交请求\nB-->>A: 返回结果';else if(kind==='pie')$('diagramSource').value='rh-pie\ntitle 实验分组\n对照组: 40\n实验组: 60';else if(kind==='bar')$('diagramSource').value='rh-bar\ntitle 实验结果\n方案一: 20\n方案二: 35\n方案三: 42';else $('diagramSource').value='flowchart TD\nA[开始] --> B{条件}\nB --> C[结束]';invalidateDiagram()};
$('diagramRun').onclick=async()=>{
 if($('diagramRun').disabled)return;
 invalidateDiagram();const n=diagramSeq,diagramSource=$('diagramSource').value,header=diagramSource.trim().split(/\r?\n/)[0].trim(),kind=header==='rh-pie'?'pie':header==='rh-bar'?'bar':header==='sequenceDiagram'?'sequence':'flowchart';$('diagramStatus').textContent='正在本机生成图表…';$('diagramRun').disabled=true;
 try{
  const svg=['pie','bar'].includes(kind)?renderDataChart(diagramSource):await (await import('./mdnice-diagram.mjs')).renderDiagram(diagramSource);if(n!==diagramSeq)return;
  // Both renderers return validated local SVG. Verify actual image decoding
  // before enabling download or insertion; WebKit may reject blob SVG URLs.
  if(typeof svg!=='string'||svg.length>1500000)throw Error('图表 SVG 超限');
  const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  const image=new Image();image.src=uri;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>12000||image.naturalHeight>12000)throw Error('图表图像尺寸无效');
  if(n!==diagramSeq)return;
  diagramKind=kind;diagramResult=svg;diagramUrl=uri;
  $('diagramPreview').src=diagramUrl;$('diagramPreview').hidden=false;$('diagramDownload').disabled=false;$('diagramInsert').disabled=false;
  $('diagramStatus').textContent='图表已生成；可导出 SVG 或压缩为文章图片。';
 }catch(e){if(n===diagramSeq)$('diagramStatus').textContent='图表生成失败：'+e.message}
 finally{$('diagramRun').disabled=false}
};
$('diagramDownload').onclick=()=>{if(diagramResult)save(diagramResult,'rhmath-'+diagramKind+'.svg','image/svg+xml')};
$('diagramInsert').onclick=async()=>{
 if(!diagramResult||!diagramUrl)return;
 const n=diagramSeq,url=diagramUrl;
 try{
  const snapshot=insertionSnapshot(library.active,source,seq,editorTools?.isComposing());
  const image=new Image();image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>12000||image.naturalHeight>12000)throw Error('图表图像尺寸无效');
  const scale=Math.min(1,720/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('图片处理不可用');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  let data;for(const q of [0.8,0.65,0.5,0.35]){data=safeRasterData(canvas.toDataURL('image/jpeg',q));if(data)break}
  if(!data)throw Error('图片超限，请下载 SVG');
  if(n!==diagramSeq)throw Error('图表已变化，请重新插入');
  const text='\n!['+({sequence:'时序图',flowchart:'流程图',pie:'饼图',bar:'条形图'}[diagramKind])+']('+data+')\n';
  commitInsertion(snapshot,library.active,source,seq,text,editorTools?.isComposing());schedule();$('diagramStatus').textContent='已插入本地图片；原始图表可另行下载 SVG。';
 }catch(e){$('diagramStatus').textContent='图表插入失败：'+e.message}
};
window.addEventListener('pagehide',invalidateDiagram);
window.addEventListener('pagehide',invalidateFormula);
$('clear').onclick=()=>{if(!confirm('清空当前本机草稿？'))return;change(x=>editDocument(checkpoint(x),{...fields(),body:''}))};
(async()=>{try{const res=await fetch('./mdnice-config.json',{cache:'no-store'});if(!res.ok)throw Error();const url=validateOrigin(await res.json(),location.origin);if(url){$('upstream').href=url;$('upstream').hidden=false;$('upstreamStatus').textContent='独立编辑器已配置；正文不会自动交接。';return}}catch{}$('upstreamStatus').textContent='独立候选尚未启用；下方本机排版可继续使用。'})();
if(typeof ResizeObserver==='function')new ResizeObserver(()=>scheduleMathFit()).observe($('preview'));
window.addEventListener('resize',()=>scheduleMathFit(true));
editorTools=mountEditorTools(document,source,schedule,()=>{clearTimeout(timer);++seq;invalidateBatch();rendered=null;$('copy').disabled=$('html').disabled=true;});
load();
