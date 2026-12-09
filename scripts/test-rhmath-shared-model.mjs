import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROFILE_KEY,validateModelProfile,saveModelProfile,readModelProfile,clearModelProfile,mountModelProfile,bindModelEdits,serializeModelProfile,parseModelProfileExport} from '../cloudflare-rh/src/latex-ai-shared-profile.js';
const presets=JSON.parse(readFileSync(new URL('../src/services/deviceApiPresets.json',import.meta.url),'utf8'));
for(const [id,p] of Object.entries(presets)){const v=validateModelProfile({protocol:p.protocol,endpoint:p.endpoint,model:p.model||'actual-model'});assert.equal(v.endpoint,p.endpoint,id)}
const p={protocol:'openai',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-chat'};
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
assert.equal(readModelProfile(storage),null);assert.deepEqual(saveModelProfile(storage,p),p);assert.deepEqual(readModelProfile(storage),p);
for(const bad of [{...p,key:'secret'},{...p,vision:true},{...p,endpoint:'http://api.example.com/v1/chat/completions'},{...p,endpoint:'https://secret@api.example.com/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions?key=secret'},{...p,endpoint:'https://api.example.com/secret/v1/chat/completions'},{...p,endpoint:'https://api.example.com/v1/chat/completions#secret'},{...p,protocol:'responses'},{...p,model:''},{...p,model:'has space'}])assert.throws(()=>saveModelProfile(storage,bad));
assert.deepEqual(readModelProfile(storage),p);
data.set(PROFILE_KEY,JSON.stringify({...p,key:'secret'}));assert.throws(()=>readModelProfile(storage));clearModelProfile(storage);assert.equal(readModelProfile(storage),null);
let applied=null,allowed=true,approved=false;const buttons={save:{},load:{},clear:{},status:{}};
mountModelProfile({...buttons,read:()=>p,apply:v=>{applied=v},canChange:()=>allowed,storage:()=>storage,approve:()=>approved});
buttons.save.onclick();assert.equal(readModelProfile(storage),null);approved=true;buttons.save.onclick();assert.deepEqual(readModelProfile(storage),p);
allowed=false;buttons.load.onclick();assert.equal(applied,null);allowed=true;buttons.load.onclick();assert.deepEqual(applied,p);
buttons.clear.onclick();assert.equal(readModelProfile(storage),null);
console.log('13个现有预设、四协议非密钥共享合同、非法路径与凭据拒绝、显式确认及执行期间阻断通过');

let invalidations=0;const inputs=[new EventTarget(),new EventTarget()];bindModelEdits(inputs,()=>invalidations++);inputs[0].dispatchEvent(new Event('input'));inputs[1].dispatchEvent(new Event('input'));inputs[0].dispatchEvent(new Event('change'));assert.equal(invalidations,2);


// Shared attachment decoding is dependency-free, runs on actual Node TextDecoder.
import {decodeAttachmentText} from '../cloudflare-rh/src/latex-ai-text-encoding.js';
{
 const input='分数运算\n公式：$x^2$，😀',utf8=new TextEncoder().encode(input);
 const le=Buffer.from(input,'utf16le'),be=Buffer.from(le).swap16();
 const cases=[
  utf8,Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),utf8]),
  Buffer.concat([Buffer.from([0xff,0xfe]),le]),Buffer.concat([Buffer.from([0xfe,0xff]),be])
 ];
 for(const bytes of cases)assert.equal(decodeAttachmentText(bytes,120000),input);
 for(const bytes of [Uint8Array.of(),Uint8Array.of(0xff),Uint8Array.of(0xc0,0xaf),Uint8Array.of(0xff,0xfe,0x61),Uint8Array.of(0xfe,0xff,0xd8,0x00),Uint8Array.of(0xff,0xfe),Uint8Array.of(0x61,0),Uint8Array.of(0xff,0xfe,0,0,0x61,0,0,0),Buffer.from('abc','utf16le')])assert.throws(()=>decodeAttachmentText(bytes,120000));
 assert.throws(()=>decodeAttachmentText(utf8,1),/大小限制/);
 const expanding=Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from('中文资料','utf16le')]);
 assert.throws(()=>decodeAttachmentText(expanding,10),/解码后/);
 assert.equal(decodeAttachmentText(expanding,12),'中文资料');
 assert.throws(()=>decodeAttachmentText('abc',120000));
 assert.throws(()=>decodeAttachmentText(utf8,NaN),/大小限制/);
 console.log('共享附件编码18项真实字节回归通过');
}

// Portable configuration does not carry keys, storage state, or connection receipts.
{
 const original={protocol:'openai',endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-chat'};
 const raw=serializeModelProfile(original),envelope=JSON.parse(raw);
 assert.deepEqual(parseModelProfileExport(raw),original);
 assert.deepEqual(Object.keys(envelope),['schema','profile']);
 assert.deepEqual(Object.keys(envelope.profile),['protocol','endpoint','model']);
 for(const bad of [{...envelope,key:'private'},{...envelope,profile:{...original,key:'private'}},{...envelope,profile:{...original,vision:true}},{...envelope,profile:{...original,endpoint:'https://example.com/v1/chat/completions?key=private'}},{...envelope,schema:'unknown'},original,null,[]])
  assert.throws(()=>parseModelProfileExport(JSON.stringify(bad)));
 assert.throws(()=>parseModelProfileExport(' '.repeat(4097)));
 assert.throws(()=>serializeModelProfile({...original,key:'private'}));
 let live={...original},imported=null,downloaded=null,permitted=true,confirmed=false,changed,revision=0;
 const exp={},imp={},file={files:[],value:'selected',addEventListener(name,fn){changed=fn}};
 const controls={save:{},load:{},clear:{},status:{}};
 mountModelProfile({...controls,exportButton:exp,importInput:file,importButton:imp,read:()=>live,apply:p=>{imported=p},canChange:()=>permitted,readRevision:()=>revision,approve:()=>confirmed,download:r=>{downloaded=r},storage:()=>{throw Error('不能读取或写入存储')}});
 exp.onclick();assert.equal(downloaded,null);confirmed=true;exp.onclick();assert.equal(downloaded,raw);
 const buffer=new TextEncoder().encode(raw);const choose=(f={size:buffer.length,arrayBuffer:async()=>buffer.buffer})=>{file.files=[f];file.value='selected';changed()};
 choose();confirmed=false;await imp.onclick();assert.equal(imported,null);
 choose();confirmed=true;await imp.onclick();assert.deepEqual(imported,original);assert.equal(file.value,'');
 imported=null;choose({size:4097,arrayBuffer:async()=>{throw Error('不可读取')}});await imp.onclick();assert.equal(imported,null);
 choose({size:1,arrayBuffer:async()=>buffer.buffer});await imp.onclick();assert.equal(imported,null);
 choose({size:buffer.length,arrayBuffer:async()=>{live={...live,model:'changed'};return buffer.buffer}});await imp.onclick();assert.equal(imported,null);
 choose({size:buffer.length,arrayBuffer:async()=>{permitted=false;return buffer.buffer}});await imp.onclick();assert.equal(imported,null);
 permitted=true;choose({size:buffer.length,arrayBuffer:async()=>{choose();return buffer.buffer}});await imp.onclick();assert.equal(imported,null);assert.equal(file.value,'selected');
 // A credential edit or an edit-and-revert changes only the context revision.
 live={...original};
 choose({size:buffer.length,arrayBuffer:async()=>{revision++;return buffer.buffer}});await imp.onclick();
 assert.equal(imported,null);assert.match(controls.status.textContent,/状态已变化/);
 choose({size:buffer.length,arrayBuffer:async()=>{live={...original,model:'other'};revision++;live={...original};revision++;return buffer.buffer}});
 await imp.onclick();assert.equal(imported,null);
 // An explicit later operation supersedes a pending import even with identical fields.
 choose({size:buffer.length,arrayBuffer:async()=>{exp.onclick();return buffer.buffer}});await imp.onclick();
 assert.equal(imported,null);assert.equal(downloaded,raw);assert.equal(file.value,'selected');
 // Subsequent fresh import remains possible.
 choose();await imp.onclick();assert.deepEqual(imported,original);
 console.log('非密钥配置导入导出、权限、过期选择、编辑版本与后续操作覆盖回归通过');
}

// Shared capability logic used by publication and exam; fake requests never use API credentials.
import {probeModel as sharedProbe,probeModelLabel as sharedLabel,resolveVision as sharedVision} from '../cloudflare-rh/src/rhmath-model-capability.js';
import {probeModel as legacyProbe} from '../cloudflare-rh/src/ai-exam-models.js';
{
 assert.equal(sharedProbe,legacyProbe);
 const config={protocol:'openai',endpoint:'https://example.com/v1/chat/completions',key:'fixture',model:'alias'};
 const nonce='RH0123456789ab';let requests=0;
 const request=async({messages,onMetadata})=>{
  requests++;assert.equal(messages.length,2);assert.equal(messages[1].content,nonce);
  onMetadata({model:' backend '});return nonce;
 };
 const receipt=await sharedProbe(config,{request,nonce});
 assert.equal(requests,1);assert.equal(receipt.text,'yes');assert.equal(receipt.vision,'unknown');
 assert.equal(receipt.reportedModel,'backend');assert.equal(sharedVision({main:config,probe:receipt}).route,'text');
 for(const reply of ['ok','',nonce+' extra'])await assert.rejects(sharedProbe(config,{nonce,request:async()=>reply}),/文本能力测试未通过/);
 for(const value of ['a\u202eb','a\nb','x'.repeat(201),null])assert.equal(sharedLabel(value),'');
 const controller=new AbortController();
 await assert.rejects(sharedProbe(config,{nonce,signal:controller.signal,request:async()=>{controller.abort();return nonce}}),e=>e.name==='AbortError');
 assert.equal(sharedVision({main:config,probe:{...receipt,vision:'yes'},helper:{}}).route,'main');
 assert.equal(sharedVision({main:{...config,key:'other'},probe:{...receipt,vision:'yes'},helper:{}}).route,'helper');
 console.log('双工作台统一探测、严格字符校验、模型标签、取消及视觉证据回归通过');
}

// No second probe or stale receipt may survive a changed authorization.
{
 const config={protocol:'openai',endpoint:'https://example.org/v1/chat/completions',key:'fixture',model:'alias'};
 const nonce='RH0123456789ab',image='data:image/png;base64,AA==',expected='AB1234';
 let current=true,requests=0;
 const assertCurrent=()=>{if(!current)throw Error('授权变化')};
 await assert.rejects(sharedProbe(config,{nonce,image,expected,assertCurrent,request:async()=>{requests++;current=false;return nonce}}),/授权变化/);
 assert.equal(requests,1);
 current=true;requests=0;
 await assert.rejects(sharedProbe(config,{nonce,image,expected,assertCurrent,request:async()=>{requests++;if(requests===1)return nonce;current=false;throw Error('HTTP failure')}}),/授权变化/);
 assert.equal(requests,2);
 current=true;requests=0;
 const unknown=await sharedProbe(config,{nonce,image,expected,assertCurrent,request:async()=>{requests++;if(requests===1)return nonce;throw Error('HTTP failure')}});
 assert.equal(unknown.vision,'unknown');assert.equal(requests,2);
 const live={...config};requests=0;
 const receipt=await sharedProbe(live,{nonce,image,expected,request:async req=>{requests++;assert.equal(req.key,'fixture');if(requests===1){live.key='different';return nonce}return expected}});
 assert.equal(requests,2);assert.equal(receipt.vision,'yes');assert.equal(receipt.config.key,'fixture');
 current=false;requests=0;
 await assert.rejects(sharedProbe(config,{nonce,assertCurrent,request:async()=>{requests++;return nonce}}),/授权变化/);
 assert.equal(requests,0);
}
