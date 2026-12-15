const $=id=>document.getElementById(id);
const examples={flange:'units("mm")\nflange = box(80, 40, 8)\n  | cut(cyl(10, 20))',box:'units("mm")\nbody = box(60, 40, 20) | bevel(vertical, 2)',assembly:'units("mm")\nbase = box(40, 40, 4)\npost = cyl(5, 20, z0=4)'};
const mime={glb:'model/gltf-binary',stl:'model/stl',step:'application/step',obj:'text/plain','3mf':'model/3mf',svg:'image/svg+xml',png:'image/png'};
let worker=null,timer=null,previewUrl=null,verifiedCode=null;
const status=s=>{$('status').textContent=s};
function controls(active){$('run').disabled=active;$('spec').disabled=active;$('cancel').disabled=!active;$('export').disabled=active||verifiedCode!==$('code').value;$('loadExample').disabled=active;$('code').readOnly=active;$('view').disabled=active;$('format').disabled=active}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').hidden=true;$('preview').removeAttribute('src');$('report').textContent=''}
function stop(message){if(worker)worker.terminate();worker=null;clearTimeout(timer);timer=null;controls(false);if(message)status(message)}
function save(bytes,name,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function start(mode){
 if(worker)return;
 const code=$('code').value,view=$('view').value,format=$('format').value;
 if(mode==='preview'){verifiedCode=null;clearPreview()}
 status(mode==='spec'?'读取规范中…':'本地严格建模中…');controls(true);
 try{worker=new Worker(new URL('./model-worker.mjs',import.meta.url),{type:'module'})}
 catch(error){stop('无法启动引擎：'+error.message);return}
 timer=setTimeout(()=>stop('运行超时，已终止计算。请简化脚本后重试。'),20000);
 worker.onerror=()=>stop('引擎加载或运行失败，请检查浏览器 WASM 支持与部署资源。');
 worker.onmessage=({data})=>{
  if(!data.ok){if(mode!=='spec')verifiedCode=null;stop('失败：'+data.error);return}
  if(mode==='spec'){
   $('prompt').hidden=false;$('prompt').closest('details').open=true;$('prompt').value='根据以下 Sculta-Pipe 规范和用户需求，只输出可执行脚本；禁止伪造操作。\n\n'+data.spec;status('已读取规范，可复制给 AI。')
  }else if(mode==='preview'){
   previewUrl=URL.createObjectURL(new Blob([data.bytes],{type:'image/png'}));$('preview').src=previewUrl;$('preview').hidden=false;verifiedCode=code;
   $('report').textContent=JSON.stringify({parts:data.report,warnings:data.warnings},null,2);status('严格检查通过；引擎计算 '+data.elapsed+' ms。')
  }else{save(data.bytes,'ruoshui-model.'+format,mime[format]);status('已生成 '+format.toUpperCase()+' 文件。')}
  stop();
 };
 worker.postMessage({mode,code,view,format});
}
function invalidate(){verifiedCode=null;clearPreview();controls(false);status('脚本或视图已变更，请重新生成预览。')}
$('run').onclick=()=>start('preview');$('export').onclick=()=>start('export');$('spec').onclick=()=>start('spec');$('cancel').onclick=()=>stop('已停止');
$('loadExample').onclick=()=>{$('code').value=examples[$('example').value];invalidate()};$('code').addEventListener('input',invalidate);$('view').addEventListener('change',invalidate);
$('saveCode').onclick=()=>save($('code').value,'ruoshui-model.sculta','text/plain;charset=utf-8');
fetch('./vendor/version.json').then(r=>{if(!r.ok)throw Error('版本文件不可用');return r.json()}).then(v=>{$('version').textContent='引擎版本：'+v.version+' · '+v.gitHead;$('source').href=v.source}).catch(()=>{$('version').textContent='引擎尚未构建或不可用'});
controls(false);
