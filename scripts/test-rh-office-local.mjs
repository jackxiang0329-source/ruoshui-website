import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {localOfficeParts,generateLocalOffice} from '../cloudflare-rh/src/latex-ai-office-local.js';
import {officeSystem,generateOfficeArtifacts} from '../cloudflare-rh/src/latex-ai-office-generate.js';
const doc={title:'数学报告 & <测试>',toc:true,pageNumbers:true,header:'研究报告',footer:'研究组',theme:'business',blocks:[{kind:'heading',text:'定理'},{kind:'equation',math:{kind:'fraction',numerator:{kind:'power',base:'x',exponent:'2'},denominator:{kind:'sqrt',body:'y'}}},{kind:'equation',math:{kind:'subscript',base:'a',index:'n'}},{kind:'table',rows:[['项目','值'],['A','12']]}]};
const excel={sheets:[{name:'科研数据',rows:[['项目','数值'],['甲',2],['乙',4],['丙',6],['中位数',{formula:'MEDIAN(B2:B4)'}],['方差',{formula:'VAR(B2:B4)'}],['标准差',{formula:'STDEV(B2:B4)'}],['=HYPERLINK("https://example.com")',null]],chart:{kind:'column',title:'样本',categoryColumn:1,valueColumn:2,startRow:2,endRow:4}}]};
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
const calls=[];
const results=await generateOfficeArtifacts(JSON.stringify({docx:doc,xlsx:excel,pptx:{title:'课件',slides:[]}}),['docx','xlsx','pptx'],{local:true,request:async({task})=>{calls.push(task.target);return {engine:'Office',filename:'document.pptx',bytes:new Uint8Array([80,75,3,4])}}});
assert.deepEqual(calls,['pptx']);
assert.deepEqual(results.map(r=>r.local),[true,true,false]);
console.log('RHMath local Office structural and ZIP regression passed.');

if(process.argv.length===4&&process.argv[2]==='--fixtures-dir'){
 const {mkdir,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');
 const dir=process.argv[3];await mkdir(dir,{recursive:true});
 for(const [target,spec] of [['docx',doc],['xlsx',excel]])await writeFile(join(dir,'sample.'+target),generateLocalOffice(target,spec).bytes);
}
