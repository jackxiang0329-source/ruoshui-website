import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createOfficeDeliveryManifest} from '../cloudflare-rh/src/latex-ai-delivery.js';
import {prepareOfficeDownload} from '../cloudflare-rh/src/latex-ai-office-download.js';
const fixture=async()=>{
 const files=['docx','xlsx','pptx'].map((target,i)=>({target,name:'document.'+target,bytes:Buffer.from([80,75,3,4,i]),local:true,evidence:{parts:3,relationships:1,roundTrip:true,scope:'generated-parts-relationships'}}));
 return {files,manifest:await createOfficeDeliveryManifest(files)};
};
const hash=b=>createHash('sha256').update(b).digest('hex');
test('完整 Office 下载包含真实摘要匹配的三格式及最新报告',async()=>{
 const {files,manifest}=await fixture();manifest.visualReports=[];
 const entries=await prepareOfficeDownload(files,manifest);
 assert.deepEqual(Object.keys(entries),['document.docx','document.xlsx','document.pptx','office-delivery.json']);
 const report=JSON.parse(new TextDecoder().decode(entries['office-delivery.json']));assert.deepEqual(report,manifest);
 for(const a of report.artifacts)assert.equal(hash(entries[a.path]),a.sha256);
});
test('独立格式下载只返回请求的文件快照',async()=>{
 const {files,manifest}=await fixture();const entries=await prepareOfficeDownload(files,manifest,{target:'xlsx'});
 assert.deepEqual(Object.keys(entries),['document.xlsx']);assert.equal(hash(entries['document.xlsx']),manifest.artifacts[1].sha256);
 files[1].bytes[4]=99;assert.equal(entries['document.xlsx'][4],1);
});
test('内容被修改的成果拒绝完整下载',async()=>{const {files,manifest}=await fixture();files[2].bytes[4]=99;await assert.rejects(prepareOfficeDownload(files,manifest),/摘要已变化/)});
test('内容被修改的单一格式拒绝下载',async()=>{const {files,manifest}=await fixture();files[0].bytes[4]=99;await assert.rejects(prepareOfficeDownload(files,manifest,{target:'docx'}),/摘要已变化/)});
test('重复清单目标拒绝下载',async()=>{const {files,manifest}=await fixture();manifest.artifacts[1]=manifest.artifacts[0];await assert.rejects(prepareOfficeDownload(files,manifest),/不匹配/)});
test('重复文件拒绝下载',async()=>{const {files,manifest}=await fixture();files[1]=files[0];await assert.rejects(prepareOfficeDownload(files,manifest),/身份无效/)});
test('错误文件路径与非 ZIP 字节拒绝下载',async()=>{const {files,manifest}=await fixture();files[0].name='../document.docx';await assert.rejects(prepareOfficeDownload(files,manifest),/身份无效/);files[0].name='document.docx';files[0].bytes[0]=0;await assert.rejects(prepareOfficeDownload(files,manifest),/身份无效/)});
test('缺失的单一格式不得产生空下载',async()=>{const {files,manifest}=await fixture();await assert.rejects(prepareOfficeDownload(files,manifest,{target:'pdf'}),/格式不存在/)});
test('摘要期间清单变化时停止下载',async()=>{const {files,manifest}=await fixture();await assert.rejects(prepareOfficeDownload(files,manifest,{digest:async b=>{manifest.visualReports=[];return new Uint8Array(createHash('sha256').update(b).digest())}}),/清单已变化/)});
test('任务快照失效时停止下载',async()=>{const {files,manifest}=await fixture();let calls=0;await assert.rejects(prepareOfficeDownload(files,manifest,{assertCurrent:()=>{if(++calls===2)throw Error('stale')}}),/stale/)});
