import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createOfficeDeliveryManifest} from '../cloudflare-rh/src/latex-ai-delivery.js';
import {mountOfficeDownloadControls} from '../cloudflare-rh/src/latex-ai-office-download.js';
// Minimal DOM simulation: exercises the actual controller and real WebCrypto, not browser navigation or ZIP encoding.
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.parent=null;this.connected=false;this.disabled=false;this.textContent=''}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}
 contains(node){return node===this||this.children.some(child=>child.contains(node))}
 get isConnected(){return this.parent?this.parent.isConnected:this.connected}
 replaceChildren(){for(const n of this.children)n.parent=null;this.children=[]}
 setAttribute(){}
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function fixture(t,{zip,unzip}={}){
 const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original});
 const files=['docx','xlsx','pptx'].map((target,i)=>({target,name:'document.'+target,type:'application/octet-stream',bytes:new Uint8Array([80,75,3,4,i]),local:true,evidence:{parts:3,relationships:1,roundTrip:true,scope:'generated-parts-relationships'}}));
 let manifest=await createOfficeDeliveryManifest(files);const root=new Element('div');root.connected=true;
 const downloads=[],packages=[];let packed=null;
 const encode=entries=>{packed=Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,new Uint8Array(v)]));return new Uint8Array([80,75,3,4,1])};
 const decode=bytes=>{if(bytes.length!==5||!packed)throw Error('fixture ZIP invalid');return packed};
 mountOfficeDownloadControls(root,files,{getManifest:()=>manifest,download:(data,name,type)=>downloads.push({data,name,type}),zip:entries=>{packages.push(entries);return zip?zip(entries,encode):encode(entries)},unzip:unzip??decode});
 const status=root.children.at(-1),button=label=>{const b=root.children.find(v=>v.textContent===label);assert.ok(b,label);return b};
 return {files,root,status,downloads,packages,button,get manifest(){return manifest},change:()=>{manifest={...manifest,visualReports:[]}}};
}
function pauseDigest(t){
 const subtle=crypto.subtle,original=subtle.digest,run=original.bind(subtle);let entered,release;
 const started=new Promise(r=>{entered=r}),gate=new Promise(r=>{release=r});
 subtle.digest=async(...args)=>{entered();await gate;return run(...args)};
 const resume=()=>{subtle.digest=original;release()};t.after(resume);
 return {started,resume};
}
test('三个单文件按钮使用真实摘要与独立快照',async t=>{
 const f=await fixture(t);
 for(const a of f.manifest.artifacts){const b=f.button('下载 '+a.target.toUpperCase());await b.onclick();assert.equal(b.disabled,false);assert.equal(f.downloads.at(-1).name,a.path);assert.equal(hash(f.downloads.at(-1).data),a.sha256);assert.match(f.status.textContent,/已核对/)}
 f.files[0].bytes[4]=99;assert.equal(f.downloads[0].data[4],0);
});
test('单独清单按钮导出最新清单',async t=>{const f=await fixture(t);f.change();await f.button('下载交付质检清单').onclick();assert.deepEqual(JSON.parse(new TextDecoder().decode(f.downloads[0].data)),f.manifest)});
test('ZIP 按钮向封装函数传递全部核验文件及清单',async t=>{
 const f=await fixture(t);await f.button('下载 Office 成果及质检清单 ZIP').onclick();assert.equal(f.downloads[0].name,'rhmath-office.zip');const entries=f.packages[0];for(const a of f.manifest.artifacts)assert.equal(hash(entries[a.path]),a.sha256);assert.deepEqual(JSON.parse(new TextDecoder().decode(entries['office-delivery.json'])),f.manifest);assert.equal(f.downloads[0].data.length,5);
});
test('内容变化拒绝下载且恢复按钮',async t=>{const f=await fixture(t);const b=f.button('下载 DOCX');f.files[0].bytes[4]=99;await b.onclick();assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/摘要已变化/);assert.equal(b.disabled,false);f.files[0].bytes[4]=0;await b.onclick();assert.equal(f.downloads.length,1)});
test('摘要计算中清单变更停止旧下载',async t=>{const f=await fixture(t),g=pauseDigest(t),b=f.button('下载 DOCX'),pending=b.onclick();await g.started;assert.equal(b.disabled,true);f.change();g.resume();await pending;assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/清单已变化/);assert.equal(b.disabled,false)});
test('后一次下载取代尚未完成的前一次操作',async t=>{const f=await fixture(t),g=pauseDigest(t),a=f.button('下载 DOCX'),b=f.button('下载 XLSX'),one=a.onclick();await g.started;const two=b.onclick();g.resume();await Promise.all([one,two]);assert.deepEqual(f.downloads.map(v=>v.name),['document.xlsx']);assert.equal(a.disabled,false);assert.equal(b.disabled,false);assert.match(f.status.textContent,/已核对/)});
test('整块下载区域脱离页面后不得触发旧文件下载',async t=>{const f=await fixture(t),g=pauseDigest(t),pending=f.button('下载 PPTX').onclick();await g.started;f.root.connected=false;g.resume();await pending;assert.equal(f.downloads.length,0)});
test('下载区域清空后不得触发旧文件下载',async t=>{const f=await fixture(t),g=pauseDigest(t),pending=f.button('下载 PPTX').onclick();await g.started;f.root.replaceChildren();g.resume();await pending;assert.equal(f.downloads.length,0)});
test('封装函数失败时不下载并明确提示',async t=>{const f=await fixture(t,{zip:()=>{throw Error('ZIP failed')}}),b=f.button('下载 Office 成果及质检清单 ZIP');await b.onclick();assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/未下载：ZIP failed/);assert.equal(b.disabled,false)});
test('封装期间清单变化也拒绝下载',async t=>{let f;f=await fixture(t,{zip:()=>{f.change();return new Uint8Array([80,75,3,4])}});await f.button('下载 Office 成果及质检清单 ZIP').onclick();assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/清单已变化/)});

test('ZIP 封装遗漏、增添或修改文件时拒绝下载',async t=>{
 for(const change of [
  entries=>{delete entries['document.xlsx']},
  entries=>{entries['extra.txt']=new Uint8Array([1])},
  entries=>{entries['document.docx'][4]^=1},
  entries=>{entries['office-delivery.json'][0]^=1}
 ]){
  const f=await fixture(t,{zip:(entries,encode)=>{change(entries);return encode(entries)}});
  const button=f.button('下载 Office 成果及质检清单 ZIP');await button.onclick();
  assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/ZIP 重读/);assert.equal(button.disabled,false);
 }
});
test('损坏ZIP拒绝下载',async t=>{const f=await fixture(t,{zip:()=>new Uint8Array([80,75,3,4])});await f.button('下载 Office 成果及质检清单 ZIP').onclick();assert.equal(f.downloads.length,0);assert.match(f.status.textContent,/未下载/)});