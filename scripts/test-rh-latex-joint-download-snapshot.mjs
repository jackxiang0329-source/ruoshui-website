import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {jointOfficeBundle} from '../cloudflare-rh/src/latex-ai-joint-bundle.js';
import {prepareOfficeDownload} from '../cloudflare-rh/src/latex-ai-office-download.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>new Uint8Array(createHash('sha256').update(b).digest());
const fixture=()=>{
 const files=['docx','xlsx','pptx'].map((target,i)=>({target,name:'document.'+target,bytes:Buffer.from([80,75,3,4,i])}));
 return {files,manifest:{schema:'rhmath-office-delivery-v1',artifacts:files.map(f=>({target:f.target,path:f.name,bytes:f.bytes.length,sha256:hash(f.bytes)})),review:{required:true},verification:{visual:'not-verified'}}};
};
const pdf=()=>new TextEncoder().encode('%PDF-1.7\nfixture\n%%EOF\n');
const report=r=>JSON.parse(new TextDecoder().decode(r.entries['office-delivery.json']));
function mutateAt(n,fn){let calls=0;return async b=>{const h=digest(b);if(++calls===n)fn();return h}}
test('联合交付拒绝异步哈希期间已核验的 Office 摘要被替换',async()=>{
 const j=fixture();await assert.rejects(jointOfficeBundle(j,{pdfStatus:'not-produced',digest:mutateAt(2,()=>{j.manifest.artifacts[0].sha256='f'.repeat(64)})}),/清单已变化/);
});
test('联合交付拒绝 PDF 核验期间的清单变化',async()=>{
 const j=fixture();await assert.rejects(jointOfficeBundle(j,{pdfStatus:'produced',pdf:pdf(),digest:mutateAt(1,()=>{j.manifest.review.required=false})}),/清单已变化/);
});
test('联合交付拒绝最后一次 PDF 核验期间的清单替换',async()=>{
 const j=fixture();await assert.rejects(jointOfficeBundle(j,{pdfStatus:'produced',pdf:pdf(),digest:mutateAt(5,()=>{j.manifest={...j.manifest,review:{required:false}}})}),/清单已变化/);
});
test('独立下载拒绝摘要期间文件名被改写',async()=>{
 const j=fixture();await assert.rejects(prepareOfficeDownload(j.files,j.manifest,{target:'docx',digest:mutateAt(1,()=>{j.files[0].name='office-delivery.json'})}),/身份已变化/);
});
test('联合交付拒绝摘要期间文件名被改写',async()=>{
 const j=fixture();await assert.rejects(jointOfficeBundle(j,{pdfStatus:'not-produced',digest:mutateAt(1,()=>{j.files[0].name='office-delivery.json'})}),/身份已变化/);
});
test('联合交付拒绝与清单摘要相符但不是 ZIP 头的 Office 文件',async()=>{
 const j=fixture();j.files[0].bytes[0]=0;j.manifest.artifacts[0].sha256=hash(j.files[0].bytes);await assert.rejects(jointOfficeBundle(j,{pdfStatus:'not-produced'}),/身份无效/);
});
test('独立下载拒绝异步期间替换文件对象',async()=>{
 const j=fixture();await assert.rejects(prepareOfficeDownload(j.files,j.manifest,{digest:mutateAt(3,()=>{j.files[0]={...j.files[0]}})}),/身份已变化/);
});
test('独立下载拒绝异步期间替换已核验的字节缓冲区',async()=>{
 const j=fixture();await assert.rejects(prepareOfficeDownload(j.files,j.manifest,{digest:mutateAt(3,()=>{j.files[0].bytes=Buffer.from(j.files[0].bytes)})}),/身份已变化/);
});
test('联合交付拒绝异步期间替换文件数组',async()=>{
 const j=fixture();await assert.rejects(jointOfficeBundle(j,{pdfStatus:'not-produced',digest:mutateAt(2,()=>{j.files=[...j.files]})}),/身份已变化/);
});
test('合法完整联合交付保留所有真实字节摘要',async()=>{
 const j=fixture(),p=pdf(),r=await jointOfficeBundle(j,{pdfStatus:'produced',pdf:p});
 for(const a of report(r).artifacts)assert.equal(hash(r.entries[a.path]),a.sha256);
 assert.equal(r.pdfArtifact.sha256,hash(p));assert.equal(report(r).jointPublication.pdfArtifact.sha256,hash(p));assert.equal(r.size,Object.values(r.entries).reduce((n,b)=>n+b.length,0));
});
test('合法部分联合交付仍明确缺少 PDF 并保留原清单',async()=>{
 const j=fixture(),before=JSON.stringify(j.manifest),r=await jointOfficeBundle(j,{pdfStatus:'not-produced'});assert.equal(r.pdfArtifact,null);assert.equal(report(r).jointPublication.partial,true);assert.equal(JSON.stringify(j.manifest),before);
});
