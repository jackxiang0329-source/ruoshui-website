import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {localOfficeParts,generateLocalOffice} from '../cloudflare-rh/src/latex-ai-office-local.js';
import {officeSystem,generateOfficeArtifacts} from '../cloudflare-rh/src/latex-ai-office-generate.js';
const doc={title:'数学报告 & <测试>',toc:true,pageNumbers:true,header:'研究报告',footer:'研究组',theme:'business',blocks:[{kind:'heading',text:'定理'},{kind:'equation',math:{kind:'fraction',numerator:{kind:'power',base:'x',exponent:'2'},denominator:{kind:'sqrt',body:'y'}}},{kind:'equation',math:{kind:'subscript',base:'a',index:'n'}},{kind:'table',rows:[['项目','值'],['A','12']]}]};
const excel={sheets:[{name:'科研数据',rows:[['项目','数值'],['甲',2],['乙',4],['丙',6],['中位数',{formula:'MEDIAN(B2:B4)'}],['方差',{formula:'VAR(B2:B4)'}],['标准差',{formula:'STDEV(B2:B4)'}],['=HYPERLINK("https://example.com")',null]],chart:{kind:'column',title:'样本',categoryColumn:1,valueColumn:2,startRow:2,endRow:4}}]};
const ppt={title:'数据报告',theme:'business',slides:[{title:'实验结果',bullets:['比较样本','保留原始数值'],chart:{kind:'column',title:'测量值',categories:['甲','乙','丙'],values:[2,4,6]}},{title:'变化趋势',bullets:['分析趋势'],chart:{kind:'line',title:'趋势',categories:['甲','乙','丙'],values:[2,4,6]}}]};
const w=localOfficeParts('docx',doc),x=localOfficeParts('xlsx',excel);
const d=w['word/document.xml'],s=x['xl/worksheets/sheet1.xml'],chart=x['xl/charts/chart1.xml'];
assert.match(d,/数学报告 &amp; &lt;测试&gt;/);
assert.match(d,/<m:oMath><m:f>/);
assert.match(d,/<m:sSup>/);
assert.match(d,/<m:rad>/);
assert.match(d,/<m:sSub>/);
assert.match(d,/TOC \\o/);
assert.match(d,/<w:tblHeader\/>/);
assert.match(w['word/footer1.xml'],/w:instr=" PAGE "/);
assert.match(w['word/header1.xml'],/研究报告/);
assert.match(s,/<f>MEDIAN\(B2:B4\)<\/f><v>4<\/v>/);
assert.match(s,/<f>VAR\(B2:B4\)<\/f><v>4<\/v>/);
assert.match(s,/<f>STDEV\(B2:B4\)<\/f><v>2<\/v>/);
assert.match(s,/t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/);
assert.match(s,/<drawing r:id="rId1"\/>/);
assert.match(chart,/<c:barChart>/);
assert.match(chart,/<a:srgbClr val="4472C4"\/>/);
assert.match(s,/fitToWidth="1" fitToHeight="0"/);
assert.match(x['xl/drawings/drawing1.xml'],/<xdr:from><xdr:col>0<\/xdr:col><xdr:colOff>0<\/xdr:colOff><xdr:row>9<\/xdr:row>/);
assert.match(chart,/科研数据&apos;!\$B\$2:\$B\$4/);
assert.match(chart,/<c:pt idx="2"><c:v>6<\/c:v>/);
assert.match(x['xl/drawings/_rels/drawing1.xml.rels'],/charts\/chart1.xml/);
assert.match(localOfficeParts('xlsx',{sheets:[{...excel.sheets[0],chart:{...excel.sheets[0].chart,kind:'line'}}]})['xl/charts/chart1.xml'],/<c:lineChart>/);
assert.throws(()=>localOfficeParts('docx',{...doc,blocks:[{kind:'equation',math:{kind:'raw',xml:'<x/>'}}]}));
assert.throws(()=>localOfficeParts('docx',{...doc,header:'\u0000'}));
assert.throws(()=>localOfficeParts('xlsx',{sheets:[{name:'x',rows:[['a'],[{formula:'SUM(A1:A2)'}]]}]}));
assert.throws(()=>localOfficeParts('xlsx',{sheets:[{name:'x',rows:[['a'],[{formula:'WEBSERVICE(A1)'}]]}]}));
assert.throws(()=>localOfficeParts('xlsx',{sheets:[{...excel.sheets[0],chart:{...excel.sheets[0].chart,endRow:99}}]}));
assert.throws(()=>localOfficeParts('xlsx',{sheets:[{...excel.sheets[0],chart:{...excel.sheets[0].chart,valueColumn:1}}]}));
assert.match(officeSystem(['docx','xlsx','pptx'],{local:true}),/pageNumbers/);
assert.match(officeSystem(['xlsx'],{local:true}),/categoryColumn/);
assert.match(officeSystem(['pptx']),/categories/);
// Actual fflate package roundtrip in Node/build environment.
for(const [target,spec,parts] of [['docx',doc,w],['xlsx',excel,x]]){
 const result=generateLocalOffice(target,spec),unzipped=unzipSync(result.bytes);
 assert.equal(result.filename,'document.'+target);
 assert.equal(strFromU8(unzipped['[Content_Types].xml']),parts['[Content_Types].xml']);
 assert.equal(Object.keys(unzipped).length,Object.keys(parts).length);
}
const p=localOfficeParts('pptx',ppt);
assert.match(p['ppt/presentation.xml'],/<p:sldMasterId/);
assert.match(p['ppt/slideMasters/slideMaster1.xml'],/<p:sldLayoutId/);
assert.match(p['ppt/theme/theme1.xml'],/264653/);
assert.match(p['ppt/slides/slide1.xml'],/比较样本/);
assert.match(p['ppt/slides/slide1.xml'],/<p:graphicFrame>/);
assert.match(p['ppt/charts/chart1.xml'],/<c:barChart>/);
assert.match(p['ppt/charts/chart2.xml'],/<c:lineChart>/);
assert.match(p['ppt/charts/chart1.xml'],/<c:externalData/);
assert.match(p['ppt/charts/_rels/chart1.xml.rels'],/Microsoft_Excel_Worksheet1.xlsx/);
const embedded=unzipSync(p['ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']);
assert.match(strFromU8(embedded['xl/worksheets/sheet1.xml']),/<v>6<\/v>/);
assert.match(strFromU8(embedded['xl/worksheets/sheet1.xml']),/测量值/);
assert.throws(()=>localOfficeParts('pptx',{...ppt,slides:[]}));
assert.throws(()=>localOfficeParts('pptx',{...ppt,theme:'custom'}));
assert.throws(()=>localOfficeParts('pptx',{...ppt,slides:[{...ppt.slides[0],chart:{...ppt.slides[0].chart,values:[2,4]}}]}));
assert.throws(()=>localOfficeParts('pptx',{...ppt,slides:[{...ppt.slides[0],chart:{...ppt.slides[0].chart,values:[2,4,Infinity]}}]}));
const native=generateLocalOffice('pptx',ppt),reopened=unzipSync(native.bytes);
assert.equal(native.filename,'document.pptx');
assert.equal(Object.keys(reopened).length,Object.keys(p).length);
assert.deepEqual(reopened['ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx'],p['ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']);
const results=await generateOfficeArtifacts(JSON.stringify({docx:doc,xlsx:excel,pptx:ppt}),['docx','xlsx','pptx'],{local:true,request:async()=>{throw Error('unexpected private service request')}});
assert.deepEqual(results.map(r=>r.target),['docx','xlsx','pptx']);
assert.deepEqual(results.map(r=>r.local),[true,true,true]);
// Package graph checks cover missing targets, duplicate IDs, external targets and unreachable parts.
import {validateGeneratedOfficeParts} from '../cloudflare-rh/src/latex-ai-office-package.js';
import {createOfficeDeliveryManifest} from '../cloudflare-rh/src/latex-ai-delivery.js';
for(const [target,parts] of [['docx',w],['xlsx',x],['pptx',p]]){
 const verified=validateGeneratedOfficeParts(target,parts);
 assert.equal(verified.parts,Object.keys(parts).length);
 assert.ok(verified.relationships>0);
 assert.equal(verified.scope,'generated-parts-relationships');
}
const broken={...p};delete broken['ppt/theme/theme1.xml'];
assert.throws(()=>validateGeneratedOfficeParts('pptx',broken));
assert.throws(()=>validateGeneratedOfficeParts('xlsx',w));
assert.throws(()=>validateGeneratedOfficeParts('docx',{...w,'word/ghost.xml':'<ghost/>'}));
assert.throws(()=>validateGeneratedOfficeParts('pptx',{...p,'ppt/presentation.xml':p['ppt/presentation.xml'].replace('r:id="rId1"','r:id="rId999"')}));
const rootRels=w['_rels/.rels'];
assert.throws(()=>validateGeneratedOfficeParts('docx',{...w,'_rels/.rels':rootRels.replace('word/document.xml','../word/document.xml')}));
assert.throws(()=>validateGeneratedOfficeParts('docx',{...w,'_rels/.rels':rootRels.replace('word/document.xml','https://example.org/document.xml')}));
assert.throws(()=>validateGeneratedOfficeParts('docx',{...w,'_rels/.rels':rootRels.replace('/>',' TargetMode="External"/>')}));
assert.throws(()=>validateGeneratedOfficeParts('docx',{...w,'_rels/.rels':rootRels.replace('</Relationships>',rootRels.match(/<Relationship [^>]+\/>/)[0]+'</Relationships>')}));
const manifest=await createOfficeDeliveryManifest(results,{attachmentCount:2,ocr:[{}],tools:{planning:'invalid',failed:1,unresolved:2},apiKey:'secret'},{
 digest:async()=>new Uint8Array(32).fill(7)
});
assert.equal(manifest.schema,'rhmath-office-delivery-v1');
assert.equal(manifest.artifacts.length,3);
assert.equal(manifest.artifacts[0].sha256,'07'.repeat(32));
assert.equal(manifest.verification.visual,'not-verified');
assert.equal(manifest.review.required,true);
const visionManifest=await createOfficeDeliveryManifest(results,{visionTranscription:{pages:3,partial:1,unreadable:1,needsReview:true,key:'secret-vision',text:'private-transcript'}});
assert.deepEqual(visionManifest.materials.visionTranscription,{status:'partial',pages:3,complete:1,partial:1,unreadable:1,requiresReview:true,accuracy:'not-verified'});
assert.ok(visionManifest.review.reasons.includes('vision-transcription-review'));
assert.ok(!/secret-vision|private-transcript/.test(JSON.stringify(visionManifest)));
const invalidVision=await createOfficeDeliveryManifest(results,{visionTranscription:{pages:3,partial:1,unreadable:1,needsReview:false}});
assert.equal(invalidVision.materials.visionTranscription.status,'invalid-record');
assert.ok(invalidVision.review.reasons.includes('vision-transcription-review'));
assert.deepEqual(manifest.review.reasons,['office-render-not-verified','office-content-not-verified','office-recalculation-not-verified','ocr-transcription-review','tool-planning-invalid','tool-failed','tool-unresolved']);
assert.equal(JSON.stringify(manifest).includes('secret'),false);
await assert.rejects(createOfficeDeliveryManifest([results[0],results[0]],{}, {digest:async()=>new Uint8Array(32)}));
await assert.rejects(createOfficeDeliveryManifest([{...results[0],evidence:null}]));
let guarded=0;
await assert.rejects(createOfficeDeliveryManifest(results,{}, {digest:async()=>new Uint8Array(32),assertCurrent:()=>{if(++guarded>1)throw Error('stale')}}));
console.log('RHMath local Office structural and ZIP regression passed.');

if(process.argv.length===4&&process.argv[2]==='--fixtures-dir'){
 const {mkdir,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');
 const dir=process.argv[3];await mkdir(dir,{recursive:true});
 for(const [target,spec] of [['docx',doc],['xlsx',excel],['pptx',ppt]])await writeFile(join(dir,'sample.'+target),generateLocalOffice(target,spec).bytes);
}

import {pdfOfficeSpec,pdfOffice} from '../cloudflare-rh/src/toolbox-office.js';
const extracted=[{page:2,lines:['中文 & <内容>','SECONDVECTOR','=HYPERLINK("https://example.org")']},{page:1,lines:['FIRSTVECTOR']}];
for(const [target,path] of [['docx','word/document.xml'],['xlsx','xl/worksheets/sheet1.xml'],['pptx','ppt/slides/slide1.xml']]){
 const result=pdfOffice(target,extracted),zip=unzipSync(new Uint8Array(await result.blob.arrayBuffer())),xml=strFromU8(zip[path]);
 assert.match(xml,/SECONDVECTOR/);assert.match(xml,/中文 &amp; &lt;内容&gt;/);
 if(target==='xlsx'){assert.match(xml,/t="inlineStr"/);assert.doesNotMatch(xml,/<f>/)}
}
assert.throws(()=>pdfOfficeSpec('docx',[{page:1,lines:[]}]),/OCR/);
assert.throws(()=>pdfOfficeSpec('pptx',[{page:1,lines:['甲'.repeat(6000)]}]),/30/);
assert.throws(()=>pdfOfficeSpec('xlsx',[{page:1,lines:Array(201).fill('text')}]),/199/);
assert.equal(pdfOfficeSpec('docx',[{page:1,lines:['😀'.repeat(1000)]}]).blocks.slice(1).map(x=>x.text).join(''),'😀'.repeat(1000));
console.log('PDF text to native Office package regression passed');

import {ocrTableWorkbook} from '../cloudflare-rh/src/toolbox-office.js';
const tableWorkbook=ocrTableWorkbook([['00123','=SUM(1,2)'],['中文 & <值>','']]);
const tableXml=strFromU8(unzipSync(new Uint8Array(await tableWorkbook.blob.arrayBuffer()))['xl/worksheets/sheet1.xml']);
assert.match(tableXml,/00123/);assert.match(tableXml,/=SUM\(1,2\)/);assert.match(tableXml,/中文 &amp; &lt;值&gt;/);assert.doesNotMatch(tableXml,/<f(?:\s|>)/);
assert.throws(()=>ocrTableWorkbook([['a'],['b','c']]));
assert.throws(()=>ocrTableWorkbook([['x'.repeat(481)]]));
console.log('OCR table native XLSX text-only roundtrip passed.');
