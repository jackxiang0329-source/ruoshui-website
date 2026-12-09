import {themeHtml,validateOrigin} from './mdnice-core.js';
const $=id=>document.getElementById(id), key='rhmath.markdown.draft.v1';
let rendered=null, seq=0, timer;
const status=s=>$('status').textContent=s;
const source=$('source');
try{const value=localStorage.getItem(key);if(value&&value.length<=50000)source.value=value}catch{}
async function update(){
 const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;
 let storageOK=true;try{localStorage.setItem(key,source.value)}catch{storageOK=false}
 try{
  const {renderMarkdown}=await import('./markdown.mjs');
  const {body}=renderMarkdown(source.value);
  const output=themeHtml(body,$('theme').value);
  if(n!==seq)return;
  const doc=new DOMParser().parseFromString(output,'text/html');
  $('preview').replaceChildren(...Array.from(doc.body.childNodes).map(x=>document.importNode(x,true)));
  rendered=output;$('copy').disabled=$('html').disabled=false;
  status('本机预览就绪 · '+source.value.length+' 字符'+(storageOK?'':' · 草稿存储不可用，请及时导出'));
 }catch(e){if(n===seq){$('preview').replaceChildren();status('排版失败：'+e.message)}}
}
function schedule(){++seq;rendered=null;$('copy').disabled=$('html').disabled=true;clearTimeout(timer);timer=setTimeout(update,150)}
source.addEventListener('input',schedule);$('theme').addEventListener('change',schedule);
$('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>200000){$('file').value='';status('文件超限');return}clearTimeout(timer);const n=++seq;rendered=null;$('copy').disabled=$('html').disabled=true;try{const t=await f.text();if(n!==seq)return;if(t.length>50000)throw Error('正文超过5万字符');source.value=t;await update()}catch(e){if(n===seq){await update();status('导入失败，保留原草稿：'+e.message)}}finally{$('file').value=''}});
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('md').onclick=()=>save(source.value,'rhmath-article.md','text/markdown;charset=utf-8');
$('html').onclick=()=>{if(rendered!==null)save(rendered,'rhmath-article.html','text/html;charset=utf-8')};
$('copy').onclick=async()=>{if(rendered===null)return;try{const doc=new DOMParser().parseFromString(rendered,'text/html');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([doc.body.innerHTML],{type:'text/html'}),'text/plain':new Blob([doc.body.textContent],{type:'text/plain'})})]);status('已复制富文本；请在目标平台核对') }catch{status('富文本剪贴板不可用，请导出 HTML')}};
$('clear').onclick=()=>{if(!confirm('清空当前本机草稿？'))return;clearTimeout(timer);source.value='';update()};
(async()=>{try{const res=await fetch('./mdnice-config.json',{cache:'no-store'});if(!res.ok)throw Error();const c=await res.json();const url=validateOrigin(c,location.origin);if(url){$('upstream').href=url;$('upstream').hidden=false;$('upstreamStatus').textContent='独立编辑器已配置；正文不会自动交接。';return}}catch{}$('upstreamStatus').textContent='独立候选尚未启用；下方本机排版可继续使用。'})();
update();
