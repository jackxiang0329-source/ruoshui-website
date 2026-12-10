import {NATIVE_GAMES,validateNativeHandoff,nativeHandoffBrief} from './gameanything-native.mjs';
const $=id=>document.getElementById(id),select=$('gaNativeGame'),status=$('gaNativeStatus'),preview=$('gaNativePreview');
for(const [id,label] of Object.entries(NATIVE_GAMES)){const o=document.createElement('option');o.value=id;o.textContent=label;select.append(o)}
function read(){return validateNativeHandoff({schema:'ruoshui-gameanything-handoff/1',title:$('gaNativeTitle').value,kind:$('gaNativeKind').value,game:select.value,mode:$('gaNativeMode').value,goal:$('gaNativeGoal').value})}
function save(text,name,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function attempt(fn){try{const p=read();preview.value=nativeHandoffBrief(p);fn(p);status.textContent='交接清单已验证；未运行本机 CLI 或启动游戏。'}catch(e){preview.value='';status.textContent=e.message}}
for(const id of ['gaNativeGame','gaNativeTitle','gaNativeKind','gaNativeMode','gaNativeGoal'])$(id).addEventListener('input',()=>{preview.value='';status.textContent='清单已修改，请重新验证。'});
$('gaNativeValidate').onclick=()=>attempt(()=>{});
$('gaNativeSave').onclick=()=>attempt(p=>save(JSON.stringify(p,null,2),'gameanything-handoff.json','application/json'));
$('gaNativeBrief').onclick=()=>attempt(p=>save(nativeHandoffBrief(p),'gameanything-brief.txt','text/plain;charset=utf-8'));
