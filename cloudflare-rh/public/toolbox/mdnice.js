import {themeHtml,validateOrigin} from './mdnice-core.js';
import {LIBRARY_KEY,initialLibrary,activeDocument,editDocument,checkpoint,restoreCheckpoint,addDocument,removeDocument,encodeLibrary,validateLibrary,persistLibrary,mergeBackup,DEFAULT_STYLE,normalizeStyle} from './mdnice-library.js';
const $=id=>document.getElementById(id), source=$('source'), key='rhmath.markdown.draft.v1';
const id=()=>crypto.randomUUID();
let rendered=null,seq=0,timer,raw=null,library,storageError=false,conflict=false;
const status=s=>$('status').textContent=s, notice=s=>$('libraryStatus').textContent=s;
try{raw=localStorage.getItem(LIBRARY_KEY);library=raw===null?initialLibrary(id(),(localStorage.getItem(key)||'').slice(0,50000)):validateLibrary(raw)}catch{storageError=true;library=initialLibrary(id());notice('原有文章库无法读取，未覆盖原数据；请导出当前备份。')}
function readStyle(){
 const candidate={accent:$('customAccent').checked?$('accent').value:'',font:Number($('font').value),line:Number($('line').value),width:Number($('width').value)};
 try{return normalizeStyle(candidate)}catch{return activeDocument(library).style||DEFAULT_STYLE}
}
function applyStyle(s){$('customAccent').checked=!!s.accent;$('accent').value=s.accent||'#244b40';for(const k of ['font','line','width'])$(k).value=String(s[k])}
function fields(){return {title:$('title').value,folder:$('folder').value,body:source.value,theme:$('theme').value,style:readStyle()}}
function capture(){library=editDocument(library,fields())}
function persist(){
 if(storageError||conflict)return false;
 try{if(raw!==null&&encodeLibrary(library)===raw)return true;const out=persistLibrary(localStorage,raw,library);library=out.next;raw=out.raw;notice('本机文章库已保存 · '+library.docs.length+' 篇');return true}catch(e){notice('未保存：'+e.message+'；请及时备份');return false}
}
function options(el,items,value){el.replaceChildren(...items.map(([v,t])=>new Option(t,v)));if(value!==undefined)el.value=value}
function refresh(){
 const d=activeDocument(library);
 const q=$('docQuery').value.trim().toLowerCase();
 options($('documents'),library.docs.filter(a=>a.id===d.id||!q||(a.folder+' '+a.title).toLowerCase().includes(q)).map(a=>[a.id,(a.folder?a.folder+' / ':'')+a.title]),d.id);
 const previous=$('history').value;options($('history'),d.history.map((v,i)=>[String(i),new Date(v.updated).toLocaleString()+' · '+v.title]),previous!==''&&d.history[Number(previous)]?previous:'0');
 $('restore').disabled=!d.history.length;
}
function load(){const d=activeDocument(library);source.value=d.body;$('title').value=d.title;$('folder').value=d.folder;$('theme').value=d.theme;applyStyle(d.style||DEFAULT_STYLE);refresh();update()}
async function update(){
 clearTimeout(timer);const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;
 capture();refresh();const storageOK=persist();
 try{
  const {renderMarkdown}=await import('./markdown-pro.mjs');
  const {body}=renderMarkdown(source.value);const output=themeHtml(body,$('theme').value,readStyle());
  if(n!==seq)return;
  const doc=new DOMParser().parseFromString(output,'text/html');
  $('preview').replaceChildren(...Array.from(doc.body.childNodes).map(x=>document.importNode(x,true)));
  rendered=output;$('copy').disabled=$('html').disabled=false;
  status('本机预览就绪 · '+source.value.length+' 字符'+(storageOK?'':' · 请导出备份'));
 }catch(e){if(n===seq){$('preview').replaceChildren();status('排版失败：'+e.message)}}
}
function schedule(){++seq;rendered=null;$('copy').disabled=$('html').disabled=true;capture();persist();clearTimeout(timer);timer=setTimeout(update,150)}
for(const el of [source,$('title'),$('folder')])el.addEventListener('input',schedule);
$('theme').addEventListener('change',schedule);
for(const k of ['customAccent','accent','font','line','width'])$(k).addEventListener('change',()=>{applyStyle(readStyle());schedule()});
$('resetStyle').onclick=()=>{applyStyle(DEFAULT_STYLE);schedule()};
$('docQuery').oninput=refresh;
for(const [button,mode] of [['viewBoth','both'],['viewEdit','edit'],['viewPreview','preview']])$(button).onclick=()=>{ $('columns').dataset.mode=mode;for(const key of ['viewBoth','viewEdit','viewPreview'])$(key).setAttribute('aria-pressed',String(key===button)) };
const snippets={heading:['## ','','标题'],bold:['**','**','文字'],quote:['> ','','引用'],code:['\n```\n','\n```\n','代码'],math:['
window.addEventListener('storage',e=>{if(e.key===LIBRARY_KEY&&e.newValue!==raw){conflict=true;notice('另一窗口已更新文章库，本窗口停止自动覆盖；请备份后重新加载。')}});
function change(fn){clearTimeout(timer);capture();try{const next=fn(library);encodeLibrary(next);library=next;load()}catch(e){update();notice(e.message)}}
$('documents').onchange=()=>{const target=$('documents').value;change(x=>({...x,active:target}))};
$('newDoc').onclick=()=>change(x=>addDocument(x,id()));
$('deleteDoc').onclick=()=>{if(confirm('删除当前文章及其历史版本？'))change(x=>removeDocument(x,x.active,id()))};
$('checkpoint').onclick=()=>change(checkpoint);
$('restore').onclick=()=>change(x=>restoreCheckpoint(x,Number($('history').value)));
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>200000){$('file').value='';status('文件超限');return}clearTimeout(timer);const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;try{const t=await f.text();if(n!==seq)return;if(t.length>50000)throw Error('正文超过5万字符');source.value=t;await update()}catch(e){if(n===seq){await update();status('导入失败，保留原草稿：'+e.message)}}finally{$('file').value=''}});
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('backupFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>6000000)throw Error('备份文件超限');
  const imported=await file.text();capture();
  const result=mergeBackup(library,imported,id);
  if(!result.added){notice('没有新增文章（完全相同的备份已跳过）');return}
  if(!confirm('合并 '+result.added+' 篇文章？保留现有文章与历史，冲突编号另存。'))return;
  change(()=>result.next);notice('已在当前文章库合并 '+result.added+' 篇；请核对本机保存状态及备份。');
 }catch(e){notice('备份导入失败：'+e.message)}finally{e.target.value=''}
};
$('backup').onclick=()=>{capture();try{save(encodeLibrary(library),'rhmath-markdown-library.json','application/json')}catch(e){notice(e.message)}};
$('md').onclick=()=>save(source.value,'rhmath-article.md','text/markdown;charset=utf-8');
$('html').onclick=()=>{if(rendered!==null)save(rendered,'rhmath-article.html','text/html;charset=utf-8')};
$('copy').onclick=async()=>{if(rendered===null)return;try{const doc=new DOMParser().parseFromString(rendered,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([doc.body.textContent],{type:'text/plain'})})]);status('已复制富文本；请在目标平台核对')}catch{status('富文本剪贴板不可用，请导出 HTML')}};
$('clear').onclick=()=>{if(!confirm('清空当前本机草稿？'))return;change(x=>editDocument(checkpoint(x),{...fields(),body:''}))};
(async()=>{try{const res=await fetch('./mdnice-config.json',{cache:'no-store'});if(!res.ok)throw Error();const url=validateOrigin(await res.json(),location.origin);if(url){$('upstream').href=url;$('upstream').hidden=false;$('upstreamStatus').textContent='独立编辑器已配置；正文不会自动交接。';return}}catch{}$('upstreamStatus').textContent='独立候选尚未启用；下方本机排版可继续使用。'})();
load();
,'
window.addEventListener('storage',e=>{if(e.key===LIBRARY_KEY&&e.newValue!==raw){conflict=true;notice('另一窗口已更新文章库，本窗口停止自动覆盖；请备份后重新加载。')}});
function change(fn){clearTimeout(timer);capture();try{const next=fn(library);encodeLibrary(next);library=next;load()}catch(e){update();notice(e.message)}}
$('documents').onchange=()=>{const target=$('documents').value;change(x=>({...x,active:target}))};
$('newDoc').onclick=()=>change(x=>addDocument(x,id()));
$('deleteDoc').onclick=()=>{if(confirm('删除当前文章及其历史版本？'))change(x=>removeDocument(x,x.active,id()))};
$('checkpoint').onclick=()=>change(checkpoint);
$('restore').onclick=()=>change(x=>restoreCheckpoint(x,Number($('history').value)));
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>200000){$('file').value='';status('文件超限');return}clearTimeout(timer);const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;try{const t=await f.text();if(n!==seq)return;if(t.length>50000)throw Error('正文超过5万字符');source.value=t;await update()}catch(e){if(n===seq){await update();status('导入失败，保留原草稿：'+e.message)}}finally{$('file').value=''}});
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('backup').onclick=()=>{capture();try{save(encodeLibrary(library),'rhmath-markdown-library.json','application/json')}catch(e){notice(e.message)}};
$('md').onclick=()=>save(source.value,'rhmath-article.md','text/markdown;charset=utf-8');
$('html').onclick=()=>{if(rendered!==null)save(rendered,'rhmath-article.html','text/html;charset=utf-8')};
$('copy').onclick=async()=>{if(rendered===null)return;try{const doc=new DOMParser().parseFromString(rendered,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([doc.body.textContent],{type:'text/plain'})})]);status('已复制富文本；请在目标平台核对')}catch{status('富文本剪贴板不可用，请导出 HTML')}};
$('clear').onclick=()=>{if(!confirm('清空当前本机草稿？'))return;change(x=>editDocument(checkpoint(x),{...fields(),body:''}))};
(async()=>{try{const res=await fetch('./mdnice-config.json',{cache:'no-store'});if(!res.ok)throw Error();const url=validateOrigin(await res.json(),location.origin);if(url){$('upstream').href=url;$('upstream').hidden=false;$('upstreamStatus').textContent='独立编辑器已配置；正文不会自动交接。';return}}catch{}$('upstreamStatus').textContent='独立候选尚未启用；下方本机排版可继续使用。'})();
load();
,'x^2'],table:['\n','\n','| 列1 | 列2 |\n|---|---|\n|内容|内容|']};
for(const button of document.querySelectorAll('[data-insert]'))button.onclick=()=>{const [prefix,suffix,fallback]=snippets[button.dataset.insert];const a=source.selectionStart,b=source.selectionEnd;const text=source.value.slice(a,b)||fallback;const insertion=prefix+text+suffix;if(source.value.length-b+a+insertion.length>50000){status('正文超过5万字符');return}source.setRangeText(insertion,a,b,'end');source.focus();schedule()};

window.addEventListener('storage',e=>{if(e.key===LIBRARY_KEY&&e.newValue!==raw){conflict=true;notice('另一窗口已更新文章库，本窗口停止自动覆盖；请备份后重新加载。')}});
function change(fn){clearTimeout(timer);capture();try{const next=fn(library);encodeLibrary(next);library=next;load()}catch(e){update();notice(e.message)}}
$('documents').onchange=()=>{const target=$('documents').value;change(x=>({...x,active:target}))};
$('newDoc').onclick=()=>change(x=>addDocument(x,id()));
$('deleteDoc').onclick=()=>{if(confirm('删除当前文章及其历史版本？'))change(x=>removeDocument(x,x.active,id()))};
$('checkpoint').onclick=()=>change(checkpoint);
$('restore').onclick=()=>change(x=>restoreCheckpoint(x,Number($('history').value)));
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>200000){$('file').value='';status('文件超限');return}clearTimeout(timer);const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;try{const t=await f.text();if(n!==seq)return;if(t.length>50000)throw Error('正文超过5万字符');source.value=t;await update()}catch(e){if(n===seq){await update();status('导入失败，保留原草稿：'+e.message)}}finally{$('file').value=''}});
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('backup').onclick=()=>{capture();try{save(encodeLibrary(library),'rhmath-markdown-library.json','application/json')}catch(e){notice(e.message)}};
$('md').onclick=()=>save(source.value,'rhmath-article.md','text/markdown;charset=utf-8');
$('html').onclick=()=>{if(rendered!==null)save(rendered,'rhmath-article.html','text/html;charset=utf-8')};
$('copy').onclick=async()=>{if(rendered===null)return;try{const doc=new DOMParser().parseFromString(rendered,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([doc.body.textContent],{type:'text/plain'})})]);status('已复制富文本；请在目标平台核对')}catch{status('富文本剪贴板不可用，请导出 HTML')}};
$('clear').onclick=()=>{if(!confirm('清空当前本机草稿？'))return;change(x=>editDocument(checkpoint(x),{...fields(),body:''}))};
(async()=>{try{const res=await fetch('./mdnice-config.json',{cache:'no-store'});if(!res.ok)throw Error();const url=validateOrigin(await res.json(),location.origin);if(url){$('upstream').href=url;$('upstream').hidden=false;$('upstreamStatus').textContent='独立编辑器已配置；正文不会自动交接。';return}}catch{}$('upstreamStatus').textContent='独立候选尚未启用；下方本机排版可继续使用。'})();
load();
