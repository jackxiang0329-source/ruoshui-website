import assert from 'node:assert/strict';
import {test} from 'node:test';
import {zipSync,unzipSync} from 'fflate';
import {generateLocalOffice} from '../cloudflare-rh/src/latex-ai-office-local.js';
import {createOfficeDeliveryManifest} from '../cloudflare-rh/src/latex-ai-delivery.js';
import {prepareOfficeDownload,verifyOfficeBundleEntries} from '../cloudflare-rh/src/latex-ai-office-download.js';
const specs={
 docx:{title:'交付核验',blocks:[{kind:'paragraph',text:'真实正文'}]},
 xlsx:{sheets:[{name:'数据',rows:[['项目','值'],['甲',2]]}]},
 pptx:{title:'交付核验',slides:[{title:'研究成果',bullets:['原始数据']}]}
};
test('真实生成三种OOXML成果及完整外层ZIP回读',async()=>{
 const files=Object.entries(specs).map(([target,spec])=>{
  const result=generateLocalOffice(target,spec);
  return {target,name:result.filename,bytes:result.bytes,evidence:result.evidence,local:true};
 });
 const manifest=await createOfficeDeliveryManifest(files);
 const entries=await prepareOfficeDownload(files,manifest);
 const packed=zipSync(entries,{level:0}),reopened=unzipSync(packed);
 assert.equal(verifyOfficeBundleEntries(entries,reopened),true);
 assert.deepEqual(JSON.parse(new TextDecoder().decode(reopened['office-delivery.json'])),manifest);
 for(const a of manifest.artifacts){
  assert.ok(Object.hasOwn(unzipSync(reopened[a.path]),'[Content_Types].xml'));
 }
 for(const change of [
  e=>delete e['document.xlsx'],
  e=>e['extra.txt']=Uint8Array.of(1),
  e=>e['document.docx'][4]^=1,
  e=>e['office-delivery.json'][0]^=1
 ]){
  const copy=Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,new Uint8Array(v)]));
  change(copy);
  assert.throws(()=>verifyOfficeBundleEntries(entries,unzipSync(zipSync(copy,{level:0}))),/ZIP 重读/);
 }
 assert.throws(()=>unzipSync(Uint8Array.of(80,75,3,4)));
});
