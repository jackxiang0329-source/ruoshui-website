import {parseScript,messages,canRepair} from './ai-core.mjs';
import {assetName,validateAsset,encodeProject,decodeProject,ASSET_LIMIT,PROJECT_LIMIT} from './project-core.mjs';
import {validate} from './model-core.mjs';
import {createHistory} from './history-core.mjs';
import {materialStatement,unchangedGeometry} from './material-core.mjs';
import {transformPlan,checkTransform} from './transform-core.mjs';
import {compareDimensions} from './measurement-core.mjs';
import {templateScript} from './templates.mjs';
import {imageMime,imageParts} from './image-core.mjs';
const $=id=>document.getElementById(id);
const examples={flange:'units("mm")\nflange = box(80, 40, 8) | cut(cyl(10, 20))',box:'units("mm")\nbody = box(60, 40, 20) | bevel(vertical, 2)',assembly:'units("mm")\nbase = box(40, 40, 4)\npost = cyl(5, 20, z0=4)'};
const mime={glb:'model/gltf-binary',stl:'model/stl',step:'application/step',obj:'text/plain','3mf':'model/3mf',svg:'image/svg+xml',png:'image/png'};
examples.geometry='units("mm")\nsolid = box(30, 30, 30)';examples.pipe='units("mm")\npipe = cyl(15, 40) | cut(cyl(10, 60))';
let active=null,previewUrl=null,verifiedCode=null,viewer=null,asset=null,measured=null,dimensionCheck=null,drawingUrl=null,drawingBytes=null,spatialResult=null,verifiedParts=null;
const history=createHistory({code:$('code').value,asset:null});
const status=s=>{$('status').textContent=s},aiStatus=s=>{$('aiStatus').textContent=s};
function controls(){const busy=!!active;const hs=history.status();$('undoEdit').disabled=busy||!hs.undo;$('redoEdit').disabled=busy||!hs.redo;$('historyStatus').textContent='本次会话历史 '+hs.index+' / '+hs.total+'（约 '+(hs.bytes/1024/1024).toFixed(2)+' MiB 上限计费）';for(const id of ['run','spec','generate','profile','loadExample','view','format','protocol','endpoint','model','key','task','repair','revise','meshFile','projectFile','importMesh','removeMesh','openProject','saveProject','template','paramA','paramB','paramC','applyTemplate','referenceImages','visionConsent'])$(id).disabled=busy;$('code').readOnly=busy;$('cancel').disabled=!busy;$('export').disabled=busy||verifiedCode!==$('code').value;$('interactive').disabled=$('export').disabled;$('resetView').disabled=busy||!viewer;for(const id of ['clipEnabled','clipAxis','clipPosition','clipReverse','previewColor','roughness','metalness','wireframe','applyAppearance','resetAppearance'])$(id).disabled=busy||!viewer;$('draw').disabled=$('export').disabled;const materialReady=!busy&&verifiedCode===$('code').value&&!!verifiedParts&&!!$('materialPart').value;for(const id of ['materialPart','materialColor','materialMetal','materialRough','commitMaterial'])$(id).disabled=!materialReady;const transformReady=!busy&&verifiedCode===$('code').value&&!!verifiedParts&&!!$('transformPart').value;for(const id of ['transformPart','transformKind','transformX','transformY','transformZ','commitTransform'])$(id).disabled=!transformReady;$('saveDrawing').disabled=busy||!drawingBytes;const validQuery=!busy&&verifiedCode===$('code').value&&!!$('queryPart').value;$('queryPart').disabled=!validQuery;$('queryOther').disabled=!validQuery;$('sectionZ').disabled=!validQuery;$('sectionQuery').disabled=!validQuery;$('clearanceQuery').disabled=!validQuery||!$('queryOther').value||$('queryPart').value===$('queryOther').value;$('saveQuery').disabled=busy||!spatialResult;$('measurePart').disabled=busy||!$('measurePart').options.length;$('measure').disabled=busy||verifiedCode!==$('code').value||!$('measurePart').value;$('compare').disabled=busy||!measured;$('saveMeasurement').disabled=busy||!measured;for(const id of ['nominalX','nominalY','nominalZ','tolerance'])$(id).disabled=busy||!measured}
function closeViewer(){viewer?.dispose();viewer=null;$('clipEnabled').checked=false;$('clipReverse').checked=false;$('clipPosition').value='50';$('clipValue').textContent='50%';$('wireframe').checked=false;$('viewer').hidden=true;$('viewerStatus').textContent=''}
function clearMeasurement(){measured=null;dimensionCheck=null;$('measurementReport').textContent='';$('measureStatus').textContent='';for(const id of ['nominalX','nominalY','nominalZ'])$(id).value='';}
function clearDrawing(){if(drawingUrl)URL.revokeObjectURL(drawingUrl);drawingUrl=null;drawingBytes=null;$('blueprint').hidden=true;$('blueprint').removeAttribute('src');$('drawingStatus').textContent=''}
function clearSpatial(){spatialResult=null;$('queryReport').textContent='';$('queryStatus').textContent=''}
function clearPreview(){verifiedParts=null;$('materialPart').replaceChildren();$('transformPart').replaceChildren();$('transformStatus').textContent='';$('materialStatus').textContent='';clearSpatial();$('queryPart').replaceChildren();$('queryOther').replaceChildren();clearDrawing();clearMeasurement();$('measurePart').replaceChildren();closeViewer();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').hidden=true;$('preview').removeAttribute('src');$('report').textContent=''}
function save(bytes,name,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function local(mode,code,signal,format='png',reference=asset,part='',extra={}){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return}
  let w,timer;function finish(e,data){clearTimeout(timer);w?.terminate();signal.removeEventListener('abort',abort);e?reject(e):resolve(data)}
  const abort=()=>finish(signal.reason||Error('已停止'));
  try{w=new Worker(new URL('./model-worker.mjs',import.meta.url),{type:'module'})}catch(e){finish(e);return}
  signal.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>finish(Error('本地计算超时，已停止')),20000);
  w.onerror=()=>finish(Error('引擎加载失败，请检查 WASM 支持与部署资源'));
  w.onmessage=({data})=>data.ok?finish(null,data):finish(Object.assign(Error(data.error),{kind:data.kind||'engine'}));
  w.postMessage({mode,code,view:$('view').value,format,asset:reference,part,...extra});
 });
}
function show(data,code){clearPreview();previewUrl=URL.createObjectURL(new Blob([data.bytes],{type:'image/png'}));$('preview').src=previewUrl;$('preview').hidden=false;verifiedCode=code;verifiedParts=data.report;for(const row of data.report){const opt=document.createElement('option');opt.value=row.name;opt.textContent=row.name;$('measurePart').append(opt);if(/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(row.name)){$('materialPart').append(opt.cloneNode(true));$('transformPart').append(opt.cloneNode(true));$('queryPart').append(opt.cloneNode(true));$('queryOther').append(opt.cloneNode(true))}}if($('queryOther').options.length>1)$('queryOther').selectedIndex=1;$('report').textContent=JSON.stringify({parts:data.report,warnings:data.warnings},null,2);status('严格检查通过；引擎计算 '+data.elapsed+' ms。')}
async function task(fn){if(active)return;history.stopTyping();const controller=new AbortController();active=controller;controls();try{await fn(controller.signal)}catch(e){status(controller.signal.aborted?'已停止':'失败：'+String(e.message||e).slice(0,4000))}finally{if(active===controller)active=null;controls()}}
$('run').onclick=()=>task(async signal=>{verifiedCode=null;clearPreview();status('本地建模中…');const code=$('code').value;show(await local('preview',code,signal),code)});
$('export').onclick=()=>task(async signal=>{const format=$('format').value,data=await local('export',$('code').value,signal,format);signal.throwIfAborted();save(data.bytes,'ruoshui-model.'+format,mime[format]);status('已生成 '+format.toUpperCase()+' 文件。')});
$('spec').onclick=()=>task(async signal=>{const data=await local('spec','',signal);$('prompt').hidden=false;$('prompt').value=data.spec;status('已读取规范，可复制给 AI。')});
$('interactive').onclick=()=>task(async signal=>{closeViewer();status('正在生成交互模型…');const data=await local('export',$('code').value,signal,'glb');const {mountViewer}=await import('./vendor/viewer.mjs');signal.throwIfAborted();$('viewer').hidden=false;try{const next=await mountViewer($('viewer'),data.bytes);if(signal.aborted){next.dispose();signal.throwIfAborted()}viewer=next;$('viewerStatus').textContent='拖动旋转、双指缩放或滚轮缩放。';status('交互预览已加载')}catch(e){closeViewer();$('viewerStatus').textContent='WebGL 不可用，仍可使用 PNG 预览。';throw e}});
$('resetView').onclick=()=>viewer?.reset();
function updateClip(){if(!viewer)return;try{viewer.setClip($('clipEnabled').checked,$('clipAxis').value,$('clipPosition').value,$('clipReverse').checked);$('clipValue').textContent=$('clipPosition').value+'%';$('viewerStatus').textContent=$('clipEnabled').checked?'仅观察剖切，原模型未变。':'已关闭观察剖切。'}catch(e){$('viewerStatus').textContent=e.message}}
for(const id of ['clipEnabled','clipAxis','clipPosition','clipReverse'])$(id).oninput=updateClip;
$('applyAppearance').onclick=()=>{if(viewer)try{viewer.setAppearance({color:$('previewColor').value,roughness:$('roughness').value,metalness:$('metalness').value,wireframe:$('wireframe').checked});$('viewerStatus').textContent='临时预览材质已应用；导出仍为原模型。'}catch(e){$('viewerStatus').textContent=e.message}};
$('transformKind').onchange=()=>{const scale=$('transformKind').value==='scale';for(const id of ['transformX','transformY','transformZ'])$(id).value=scale?'1':'0';$('transformStatus').textContent=scale?'输入相对于包围盒中心的三个缩放倍率。':'输入模型单位下的三个平移量。'};
$('commitTransform').onclick=()=>task(async signal=>{
 const base=$('code').value,prior=verifiedParts,part=$('transformPart').value;
 if(!prior||verifiedCode!==base)throw Error('请先严格验证模型');
 const plan=transformPlan(part,$('transformKind').value,['transformX','transformY','transformZ'].map(id=>$(id).value),prior);
 const candidate=base+'\n'+plan.statement+'\n';validate(candidate,'quad','glb');
 if(!confirm('将变换 '+part+' 并写入脚本。可能改变装配间隙；继续？'))return;
 $('transformStatus').textContent='正在验证变换后的模型…';
 try{const data=await local('preview',candidate,signal);signal.throwIfAborted();if(!checkTransform(prior,data.report,plan))throw Error('预期包围盒、体积或其他部件统计不一致');
 $('code').value=candidate;recordEdit();show(data,candidate);$('transformPart').value=part;$('transformStatus').textContent='变换已写入脚本；几何统计核对通过。请重新检查装配间隙。'}
 catch(e){$('transformStatus').textContent='变换未提交，保留原脚本与预览。';throw e}
});
$('commitMaterial').onclick=()=>task(async signal=>{
 const part=$('materialPart').value,base=$('code').value,prior=verifiedParts;
 if(!prior||verifiedCode!==base)throw Error('请先严格验证模型');
 const statement=materialStatement(part,{color:$('materialColor').value,metallic:$('materialMetal').value,roughness:$('materialRough').value},prior.map(p=>p.name));
 const candidate=base+'\n'+statement+'\n';validate(candidate,'quad','glb');
 if(!confirm('将替换 '+part+' 的整件材质（可能覆盖原纹理、透明度及分面材质），并写入脚本。继续？'))return;
 $('materialStatus').textContent='正在重新验证完整模型…';
 try{const data=await local('preview',candidate,signal);signal.throwIfAborted();if(!unchangedGeometry(prior,data.report))throw Error('修改前后几何统计不一致，拒绝替换');
 $('code').value=candidate;recordEdit();show(data,candidate);$('materialStatus').textContent='材质指令已写入脚本；几何统计一致。可撤销，GLB 导出使用新材质。'}
 catch(e){$('materialStatus').textContent='材质修改未提交，保留原脚本与预览。';throw e}
});
$('resetAppearance').onclick=()=>{if(viewer){viewer.setAppearance(null);$('wireframe').checked=false;$('viewerStatus').textContent='原材质已恢复。'}};
$('draw').onclick=()=>task(async signal=>{
 clearDrawing();$('drawingStatus').textContent='正在生成三视工程图…';
 try{const data=await local('export',$('code').value,signal,'svg');signal.throwIfAborted();const svg=new TextDecoder('utf-8',{fatal:true}).decode(data.bytes);const parsed=new DOMParser().parseFromString(svg,'image/svg+xml');
 if(parsed.querySelector('parsererror')||parsed.documentElement.localName!=='svg'||parsed.documentElement.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('工程图不是有效 SVG');
 drawingBytes=data.bytes;drawingUrl=URL.createObjectURL(new Blob([drawingBytes],{type:'image/svg+xml'}));$('blueprint').src=drawingUrl;$('blueprint').hidden=false;$('drawingStatus').textContent='原生 SVG 已生成；请核对模型单位与尺寸。'}catch(e){$('drawingStatus').textContent='工程图未生成';throw e}
});
$('saveDrawing').onclick=()=>{if(drawingBytes)save(drawingBytes,'ruoshui-blueprint.svg','image/svg+xml')};
function showMeasurement(){ $('measurementReport').textContent=JSON.stringify({measurement:measured,dimensionCheck},null,2); }
$('measurePart').onchange=()=>{clearMeasurement();controls()};
$('measure').onclick=()=>task(async signal=>{
 const part=$('measurePart').value;clearMeasurement();$('measureStatus').textContent='正在提取部件特征…';
 try{const data=await local('measure',$('code').value,signal,'png',asset,part);signal.throwIfAborted();measured=data.measurement;showMeasurement();$('measureStatus').textContent='模型单位：'+measured.unit+'；可核对名义尺寸。'}catch(e){$('measureStatus').textContent='测量未完成';throw e}
});
for(const id of ['nominalX','nominalY','nominalZ','tolerance'])$(id).oninput=()=>{dimensionCheck=null;if(measured){showMeasurement();$('measureStatus').textContent='尺寸条件已变更，尚未核对（'+measured.unit+'）'}};
$('compare').onclick=()=>task(async()=>{dimensionCheck=compareDimensions(measured.size,['nominalX','nominalY','nominalZ'].map(id=>$(id).value),$('tolerance').value);showMeasurement();$('measureStatus').textContent=dimensionCheck.pass===null?'未填写名义尺寸':dimensionCheck.pass?'所选包围盒尺寸在公差内':'所选包围盒尺寸超出公差'});
for(const id of ['queryPart','queryOther','sectionZ'])$(id).oninput=()=>{clearSpatial();controls()};
function spatial(kind){return task(async signal=>{clearSpatial();$('queryStatus').textContent='正在执行原生几何查询…';try{const data=await local('query',$('code').value,signal,'png',asset,$('queryPart').value,{query:kind,other:$('queryOther').value,z:$('sectionZ').value});signal.throwIfAborted();spatialResult=data.queryReport;$('queryReport').textContent=JSON.stringify(spatialResult,null,2);$('queryStatus').textContent=kind==='section'?'水平截面已计算（'+spatialResult.unit+'）':'原生间隙检查：'+({CLEAR:'未检测到相交或贴合',CONTACT:'接触',INTERSECTING:'相交'}[spatialResult.state]||spatialResult.state)}catch(e){$('queryStatus').textContent='查询未完成';throw e}})}
$('sectionQuery').onclick=()=>spatial('section');$('clearanceQuery').onclick=()=>spatial('clearance');
$('saveQuery').onclick=()=>{if(spatialResult)save(JSON.stringify({schema:'ruoshui-sculta-spatial-v1',result:spatialResult},null,2),'ruoshui-spatial-query.json','application/json')};
$('saveMeasurement').onclick=()=>{if(measured)save(JSON.stringify({schema:'ruoshui-sculta-measurement-v1',measurement:measured,dimensionCheck},null,2),'ruoshui-measurement.json','application/json')};
$('profile').onclick=()=>task(async()=>{const {readModelProfile}=await import('./vendor/ai.mjs');const p=readModelProfile(localStorage);if(!p)throw Error('尚无本机共享配置');if(!confirm('载入 '+p.endpoint+' / '+p.model+'？将清空本页密钥。'))return;$('protocol').value=p.protocol;$('endpoint').value=p.endpoint;$('model').value=p.model;$('key').value='';aiStatus('已载入非密钥配置；请重新输入密钥。')});
$('generate').onclick=()=>task(async signal=>{
 const {requestAiProject,aiEndpoint}=await import('./vendor/ai.mjs');
 const config={protocol:$('protocol').value,endpoint:$('endpoint').value.trim(),model:$('model').value.trim(),key:$('key').value};
 const demand=$('task').value.trim(),repair=$('repair').checked,prior=$('revise').checked?$('code').value:'';
 if(!demand||!config.key.trim()||!config.model)throw Error('请填写建模需求、API Key 与具体模型 ID');
 const endpoint=aiEndpoint(config.endpoint,config.protocol,config.model);
 const files=[...$('referenceImages').files];
 if(files.length>2||files.some(file=>file.size>2*1024*1024||!file.size))throw Error('最多两张参考图片，每张 2 MiB');
 if(files.length&&!$('visionConsent').checked)throw Error('请确认所选模型支持视觉输入且同意发送图片');
 if(!confirm('向 '+endpoint+' 发送建模需求、引擎规范'+(prior?'及当前脚本':'')+(files.length?'及 '+files.length+' 张原始参考图片（可能含元数据）':'')+'？模型：'+config.model+'。最多 '+(repair?2:1)+' 次计费请求；自动修复时会发送候选脚本与本地报错。'))return;
 const images=[];
 for(const file of files){const bytes=new Uint8Array(await file.arrayBuffer());signal.throwIfAborted();const type=imageMime(bytes);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));images.push('data:'+type+';base64,'+btoa(binary))}
 imageParts(images);
 const spec=(await local('spec','',signal)).spec;
 let candidate='',error='';
 try{for(let attempt=0;attempt<=(repair?1:0);attempt++){
  signal.throwIfAborted();aiStatus('模型请求 '+(attempt+1)+' / '+(repair?2:1)+'；可能产生费用');
  const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(Error('模型请求超时')),120000);
  const abort=()=>timeout.abort(signal.reason);signal.addEventListener('abort',abort,{once:true});
  try{signal.throwIfAborted();candidate=parseScript(await requestAiProject({...config,messages:messages({task:demand,spec,prior:attempt?candidate:prior,error,images:attempt?[]:images}),signal:timeout.signal}))}finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
  try{const data=await local('preview',candidate,signal);signal.throwIfAborted();$('code').value=candidate;recordEdit();show(data,candidate);aiStatus('AI 脚本通过严格几何检查；请核对实际尺寸与需求。');return}
  catch(e){if(signal.aborted||attempt||!repair||!canRepair(e))throw e;error=e.message;aiStatus('本地几何检查失败，准备唯一一次修复请求。')}
 }}catch(e){aiStatus('生成未通过；原有脚本及预览未替换。');throw e}
});
$('cancel').onclick=()=>{active?.abort(Error('已停止'));status('正在停止…')};
function setAsset(next){asset=next;$('assetStatus').textContent=asset?asset.name+' · '+asset.bytes.length+' 字节（本机）':'无参考网格'}
function recordEdit(typing=false){history.record({code:$('code').value,asset},{typing});}
function restoreHistory(step){if(active)return;const next=step<0?history.undo():history.redo();if(!next)return;setAsset(next.asset);$('code').value=next.code;invalidate();status('已恢复历史版本，尚未验证；请重新生成预览。')}
$('undoEdit').onclick=()=>restoreHistory(-1);$('redoEdit').onclick=()=>restoreHistory(1);
$('code').addEventListener('blur',()=>history.stopTyping());
function invalidate(){verifiedCode=null;clearPreview();controls();status('脚本或视图已变更，请重新生成预览。')}
$('loadExample').onclick=()=>{if(asset&&!confirm('载入示例将移除当前参考网格，继续？'))return;setAsset(null);$('code').value=examples[$('example').value];recordEdit();invalidate()};$('code').addEventListener('input',()=>{recordEdit(true);invalidate()});$('view').addEventListener('change',invalidate);
$('importMesh').onclick=()=>task(async signal=>{
 const file=$('meshFile').files[0];if(!file||file.size>ASSET_LIMIT||!file.size)throw Error('请选择 8 MiB 以内的模型');
 if(!confirm('导入将替换当前脚本和参考网格；通过严格检查后才生效。继续？'))return;
 const next=validateAsset({name:assetName(file.name),bytes:new Uint8Array(await file.arrayBuffer())});signal.throwIfAborted();
 const code='units("mm")\npart = load("'+next.name+'")';
 const data=await local('preview',code,signal,'png',next);signal.throwIfAborted();setAsset(next);$('code').value=code;recordEdit();show(data,code);
});
$('removeMesh').onclick=()=>{if(asset&&confirm('移除参考网格？引用该网格的脚本需修改。')){setAsset(null);recordEdit();invalidate()}};
$('saveProject').onclick=()=>task(async()=>save(encodeProject($('code').value,asset),'ruoshui.sculta-project.json','application/json'));
$('openProject').onclick=()=>task(async signal=>{
 const file=$('projectFile').files[0];if(!file||!file.size||file.size>PROJECT_LIMIT)throw Error('请选择 12 MiB 以内的项目');
 if(!confirm('打开文件将替换当前脚本与参考网格，继续？'))return;
 const raw=await file.text();signal.throwIfAborted();const p=/\.sculta$/i.test(file.name)?{code:raw,asset:null}:decodeProject(raw);
 validate(p.code,'quad','glb');setAsset(p.asset);$('code').value=p.code;recordEdit();invalidate();status('项目已载入，尚未验证；请生成预览。');
});
function templateFields(){const kind=$('template').value;$('labelA').textContent=({sphere:'半径（mm）',ellipsoid:'半轴 a（mm）',torus:'大半径（mm）',cone:'底半径（mm）',water:'O–H 距离（示意 mm）',sc:'晶格边长（示意 mm）',bcc:'晶格边长（示意 mm）',fcc:'晶格边长（示意 mm）'})[kind];$('paramBRow').hidden=!['ellipsoid','torus','cone'].includes(kind);$('labelB').textContent=kind==='ellipsoid'?'半轴 b（mm）':kind==='torus'?'小半径（mm）':'高度（mm）';$('paramCRow').hidden=kind!=='ellipsoid'}
$('template').onchange=templateFields;templateFields();
$('applyTemplate').onclick=()=>task(async signal=>{const code=templateScript($('template').value,{a:$('paramA').value,b:$('paramB').value,c:$('paramC').value});if(!confirm('生成模板将替换当前脚本及参考网格；通过严格检查后才生效。继续？'))return;const data=await local('preview',code,signal,'png',null);signal.throwIfAborted();setAsset(null);$('code').value=code;recordEdit();show(data,code)});
$('saveCode').onclick=()=>save($('code').value,'ruoshui-model.sculta','text/plain;charset=utf-8');
fetch('./vendor/version.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{$('version').textContent='Sculta '+v.version+' · '+v.gitHead+' / Three.js '+v.threeVersion;$('source').href=v.source}).catch(()=>{$('version').textContent='引擎尚未构建或不可用'});
window.addEventListener('pagehide',()=>{active?.abort();clearPreview();$('key').value='';$('referenceImages').value='';$('visionConsent').checked=false});window.addEventListener('pageshow',()=>{if(!previewUrl)verifiedCode=null;controls()});controls();
