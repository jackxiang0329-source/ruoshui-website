import {NATIVE_GAMES,validateNativeHandoff,nativeHandoffBrief,verifyNativeReceipt} from './gameanything-native.mjs';
const $=id=>document.getElementById(id),select=$('gaNativeGame'),status=$('gaNativeStatus'),preview=$('gaNativePreview');
for(const [id,label] of Object.entries(NATIVE_GAMES)){const o=document.createElement('option');o.value=id;o.textContent=label;select.append(o)}
function read(){return validateNativeHandoff({schema:'ruoshui-gameanything-handoff/1',title:$('gaNativeTitle').value,kind:$('gaNativeKind').value,game:select.value,mode:$('gaNativeMode').value,goal:$('gaNativeGoal').value})}
function save(text,name,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function attempt(fn){try{const p=read();preview.value=nativeHandoffBrief(p);fn(p);status.textContent='交接清单已验证；未运行本机 CLI 或启动游戏。'}catch(e){preview.value='';status.textContent=e.message}}
for(const id of ['gaNativeGame','gaNativeTitle','gaNativeKind','gaNativeMode','gaNativeGoal'])$(id).addEventListener('input',()=>{preview.value='';status.textContent='清单已修改，请重新验证。'});
$('gaNativeValidate').onclick=()=>attempt(()=>{});
$('gaNativeSave').onclick=()=>attempt(p=>save(JSON.stringify(p,null,2),'gameanything-handoff.json','application/json'));
$('gaNativeBrief').onclick=()=>attempt(p=>save(nativeHandoffBrief(p),'gameanything-brief.txt','text/plain;charset=utf-8'));

const receiptInput=$('gaNativeReceipt'),manifestInput=$('gaNativeOriginal'),receiptStatus=$('gaNativeReceiptStatus');
let generation=0;
for(const el of [receiptInput,manifestInput])el.addEventListener('change',()=>{generation++;receiptStatus.textContent='文件已变更，请重新核对。'});
$('gaNativeCheckReceipt').onclick=async()=>{
 const epoch=++generation;
 try{
  const mf=manifestInput.files?.[0],rf=receiptInput.files?.[0];
  if(!mf||!rf||mf.size>65536||rf.size>4096||!mf.size||!rf.size)throw Error('请选择原始清单与回执文件（容量限制64 KiB和4 KiB）');
  if(!globalThis.crypto?.subtle)throw Error('浏览器不支持本地 SHA-256，请使用安全上下文');
  const raw=await mf.arrayBuffer(),receipt=JSON.parse(await rf.text());
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
  const result=verifyNativeReceipt(receipt,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),digest);
  if(epoch!==generation)return;
  const label={cli_exit_zero:'CLI 报告正常退出',cli_exit_nonzero:'CLI 报告非零退出',unknown:'CLI 执行状态未知'}[result.status];
  receiptStatus.textContent='清单摘要与字段一致；'+label+'（'+result.at+'）。本机自报回执未签名，不证明项目实际存在、构建或试玩成功。';
 }catch(e){if(epoch===generation)receiptStatus.textContent='核对失败：'+String(e.message||'错误').slice(0,200)}
};
