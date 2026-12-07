import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bytesBase64,decodeProfessionalResult,requestProfessional,loadElegantAssets} from '../cloudflare-rh/src/latex-ai-professional.js';
const encode=s=>bytesBase64(new TextEncoder().encode(s));
const task={op:'pandoc',source:'markdown',target:'latex',data:encode('中文')};
const value={engine:'Pandoc',filename:'converted.tex',data:encode('\\(x^2\\)'),scope:'Review'};
assert.equal(decodeProfessionalResult(value,task).text,'\\(x^2\\)');
assert.throws(()=>decodeProfessionalResult({...value,filename:'../../converted.tex'},task));
assert.throws(()=>decodeProfessionalResult({...value,engine:'Lean 4'},task));
assert.throws(()=>decodeProfessionalResult({...value,data:'not-base64'},task));
assert.throws(()=>decodeProfessionalResult({...value,filename:'converted.docx'},{...task,target:'docx'}));
const origin='https://private.example.com',token='a'.repeat(32),body=JSON.stringify(value);
let calls=0;
const fake=async(url,init)=>{
 calls++;assert.equal(url,origin+'/rhmath-private-native/professional');
 assert.equal(init.headers.Authorization,'Bearer '+token);
 assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
 assert.deepEqual(JSON.parse(init.body),task);
 return new Response(body,{headers:{'Content-Type':'application/json','Content-Length':String(new TextEncoder().encode(body).length)}});
};
assert.equal((await requestProfessional({origin,token,task,fetcher:fake})).text,'\\(x^2\\)');
assert.equal(calls,1);
await assert.rejects(requestProfessional({origin:'http://private.example.com',token,task,fetcher:fake}));
await assert.rejects(requestProfessional({origin,token,task,fetcher:async()=>new Response(body,{headers:{'Content-Type':'application/json','Content-Length':'1'}})}));
const gitHash=data=>createHash('sha1').update(Buffer.from('blob '+data.length+'\0')).update(data).digest('hex');
const expected={custom:['elegantbook','ad8bb9ce1d0669c8846cc90708901b823aedb72e'],elegantnote:['elegantnote','f1edb8d79916ce50418d3e600c94431e8eacd331'],elegantpaper:['elegantpaper','5f9d78c2dd33e724789dc4411b95327bea4ea64a']};
for(const [key,[name,hash]] of Object.entries(expected)){
 const assets=await loadElegantAssets(key,async path=>new Response(await readFile('cloudflare-rh/public'+path)));
 assert.equal(assets.length,3);
 assert.equal(assets[0][0],name+'.cls');
 assert.equal(gitHash(assets[0][1]),hash);
 assert.equal(gitHash(assets[1][1]),'22443139013ab40db49fd63c293bd28363c3548b');
 assert.match(new TextDecoder().decode(assets[2][1]),/github\.com\/ElegantLaTeX\//);
}
assert.deepEqual(await loadElegantAssets('paper',()=>{throw Error('unexpected fetch')}),[]);
console.log('Professional tool protocol and exact Elegant upstream assets regression passed.');

import {toolboxOcr} from '../cloudflare-rh/src/toolbox-ocr.js';
const png=new File([Uint8Array.of(137,80,78,71,13,10,26,10)],'fixture.png'),pdf=new File(['%PDF-fixture'],'fixture.pdf');
let ocrCalls=0;
const ocrRequest=async ({origin:o,token:t,task})=>{ocrCalls++;assert.equal(o,origin);assert.equal(t,token);assert.ok(['png','pdf'].includes(task.format));assert.ok(['paddleocr','mineru'].includes(task.op));return {engine:task.op==='mineru'?'MinerU':'PaddleOCR',filename:'recognized.md',text:'测试转录 <script>不执行</script>'}};
const conf={origin,token,consent:true,request:ocrRequest};
for(const [id,f] of [['ocr-image',png],['ocr-pdf-paddle',pdf],['ocr-pdf-mineru',pdf]])assert.match(await toolboxOcr(id,f,conf),/测试转录/);
assert.equal(ocrCalls,3);
await assert.rejects(toolboxOcr('ocr-image',png,{...conf,consent:false}),/未授权/);
await assert.rejects(toolboxOcr('ocr-image',pdf,conf),/格式/);
await assert.rejects(toolboxOcr('ocr-image',new File(['bad'],'bad.png'),conf),/不匹配/);
await assert.rejects(toolboxOcr('ocr-image',png,{...conf,token:'bad'}),/令牌/);
await assert.rejects(toolboxOcr('ocr-image',png,{...conf,origin:'http://private.example.com'}),/HTTPS/);
const ac=new AbortController();ac.abort();await assert.rejects(toolboxOcr('ocr-image',png,{...conf,signal:ac.signal}));
assert.equal(ocrCalls,3);
console.log('Private OCR client: explicit consent, format, token, abort and mock response verified (no live engine claim).');

import {toolboxPdfSecurity} from '../cloudflare-rh/src/toolbox-ocr.js';
const secured={origin,token,consent:true,ownerPassword:'Owner-secret-123',userPassword:'User-secret-456'};
let securityCalls=0;
const pdfRequest=async ({task})=>{securityCalls++;assert.equal(task.ownerPassword,secured.ownerPassword);assert.equal(task.op==='pdf-encrypt'?task.userPassword:undefined,task.op==='pdf-encrypt'?secured.userPassword:undefined);return {engine:'pikepdf',filename:task.op==='pdf-encrypt'?'encrypted.pdf':'decrypted.pdf',bytes:new TextEncoder().encode('%PDF-fixture')}};
for(const id of ['pdf-encrypt','pdf-decrypt'])assert.equal((await toolboxPdfSecurity(id,pdf,{...secured,request:pdfRequest})).blob.type,'application/pdf');
await assert.rejects(toolboxPdfSecurity('pdf-encrypt',pdf,{...secured,consent:false,request:pdfRequest}),/授权/);
await assert.rejects(toolboxPdfSecurity('pdf-encrypt',pdf,{...secured,userPassword:secured.ownerPassword,request:pdfRequest}),/不同/);
await assert.rejects(toolboxPdfSecurity('pdf-decrypt',pdf,{...secured,ownerPassword:'',request:pdfRequest}),/所有者/);
assert.equal(securityCalls,2);
assert.throws(()=>decodeProfessionalResult({engine:'pikepdf',filename:'encrypted.pdf',data:encode('not pdf'),scope:'Review'},{op:'pdf-encrypt'}),/PDF/);
console.log('PDF security client protocol verified (mock transport only).');

import {toolboxOfficeRender} from '../cloudflare-rh/src/toolbox-ocr.js';
const officeFixture=new File([Uint8Array.of(80,75,3,4)],'sample.docx');
let renderCalls=0;
const renderOpts={origin,token,consent:true,request:async({task})=>{renderCalls++;assert.deepEqual(task,{op:'office-pdf',format:'docx',data:'UEsDBA=='});return {engine:'LibreOffice',filename:'converted.pdf',bytes:new TextEncoder().encode('%PDF-fixture')}}};
assert.equal((await toolboxOfficeRender('docx-render-pdf',officeFixture,renderOpts)).name,'rhmath-docx-rendered.pdf');
await assert.rejects(toolboxOfficeRender('docx-render-pdf',officeFixture,{...renderOpts,consent:false}),/授权/);
await assert.rejects(toolboxOfficeRender('xlsx-render-pdf',officeFixture,renderOpts),/格式/);
await assert.rejects(toolboxOfficeRender('docx-render-pdf',new File(['bad!'],'bad.docx'),renderOpts),/ZIP/);
assert.equal(renderCalls,1);
console.log('Office native-render client protocol verified with mock transport.');

import {toolboxPdfVerify} from '../cloudflare-rh/src/toolbox-ocr.js';
const digest=createHash('sha256').update(new Uint8Array(await pdf.arrayBuffer())).digest('hex');
const verifyReport={schema:'rhmath-pdf-signature-v1',fileSha256:digest,signatureCount:0,signatures:[],scope:'integrity only'};
let verifyCalls=0;
const verifyOpts={origin,token,consent:true,request:async({task})=>{verifyCalls++;assert.equal(task.op,'pdf-verify-signature');assert.deepEqual(Object.keys(task).sort(),['data','op']);return {engine:'pyHanko',filename:'signature-report.json',text:JSON.stringify(verifyReport)}}};
assert.deepEqual(JSON.parse(await toolboxPdfVerify(pdf,verifyOpts)),verifyReport);
await assert.rejects(toolboxPdfVerify(pdf,{...verifyOpts,consent:false}),/授权/);
await assert.rejects(toolboxPdfVerify(pdf,{...verifyOpts,request:async()=>({engine:'pyHanko',filename:'signature-report.json',text:JSON.stringify({...verifyReport,fileSha256:'bad'})})}),/不一致/);
assert.equal(verifyCalls,1);
console.log('Signature report protocol and file identity checks passed (mock transport).');

for(const [id,format,target] of [['docx-odf','docx','odt'],['xlsx-odf','xlsx','ods'],['pptx-odf','pptx','odp']]){
 const f=new File([Uint8Array.of(80,75,3,4,1)],'fixture.'+format);
 const o=await toolboxOfficeRender(id,f,{origin:'https://example.test',token:'a'.repeat(32),consent:true,request:async({task})=>{assert.equal(task.op,'office-odf');assert.equal(task.format,format);return {engine:'LibreOffice',filename:'converted.'+target,bytes:Uint8Array.of(80,75,3,4,2)}}});
 assert.equal(o.name,'rhmath-converted.'+target);
}

import {toolboxPortrait} from '../cloudflare-rh/src/toolbox-ocr.js';
const pngHeader=Uint8Array.of(137,80,78,71,13,10,26,10,0);
const portraitFile=new File([pngHeader],'fixture.png',{type:'image/png'});
const portraitOpts={origin,token,consent:true,request:async({task})=>{assert.equal(task.op,'portrait-mask');assert.equal(task.format,'png');return {engine:'ONNX Runtime',filename:'portrait-mask.png',bytes:pngHeader}}};
assert.equal((await toolboxPortrait(portraitFile,portraitOpts)).name,'rhmath-portrait-mask.png');
await assert.rejects(toolboxPortrait(portraitFile,{...portraitOpts,consent:false}),/授权/);
await assert.rejects(toolboxPortrait(portraitFile,{...portraitOpts,origin:'http://example.invalid'}),/HTTPS/);
await assert.rejects(toolboxPortrait(new File(['not png!'],'fixture.png'),portraitOpts),/不匹配/);
console.log('Private portrait inference consent and image signature checks passed.');

const selfieOpts={...portraitOpts,mode:'portrait-selfie',request:async({task})=>{assert.equal(task.op,'portrait-selfie');assert.equal(task.format,'png');return {engine:'LiteRT',filename:'portrait-selfie.png',bytes:pngHeader}}};
assert.equal((await toolboxPortrait(portraitFile,selfieOpts)).name,'rhmath-portrait-selfie.png');
await assert.rejects(toolboxPortrait(portraitFile,{...selfieOpts,request:portraitOpts.request}));
await assert.rejects(toolboxPortrait(portraitFile,{...selfieOpts,mode:'unknown'}),/无效模型/);
console.log('Fixed official selfie model protocol regression passed.');

import {toolboxContractVerify} from '../cloudflare-rh/src/toolbox-ocr.js';
const certPin='a'.repeat(64),signedRow={index:1,field:'fixture',status:'checked',intact:true,valid:true,coverage:'ENTIRE_FILE',wholeFileCryptographicallyValid:true,certificateTrust:'not-established',certificateSha256:certPin,postSignatureChangePolicy:'not-evaluated'};
const mockContract=signatures=>({origin,token,consent:true,request:async()=>({engine:'pyHanko',filename:'signature-report.json',text:JSON.stringify({...verifyReport,signatureCount:signatures.length,signatures})})});
const verifiedContract=JSON.parse(await toolboxContractVerify(pdf,{...mockContract([signedRow]),expectedFileSha:digest.toUpperCase(),expectedCertificateSha:certPin}));
assert.equal(verifiedContract.conclusion,'cryptographic-coverage-only');assert.equal(verifiedContract.certificateTrust,'not-established');
assert.equal(verifiedContract.matchingWholeFileSignatureCount,1);
assert.equal(JSON.parse(await toolboxContractVerify(pdf,{...mockContract([signedRow]),expectedFileSha:'0'.repeat(64)})).conclusion,'file-pin-mismatch');
assert.equal(JSON.parse(await toolboxContractVerify(pdf,{...mockContract([signedRow]),expectedCertificateSha:'b'.repeat(64)})).conclusion,'no-matching-whole-file-certificate');
assert.equal(JSON.parse(await toolboxContractVerify(pdf,mockContract([]))).conclusion,'unsigned');
assert.equal(JSON.parse(await toolboxContractVerify(pdf,mockContract([{...signedRow,coverage:'ENTIRE_REVISION',wholeFileCryptographicallyValid:false}]))).conclusion,'no-verified-whole-file-signature');
await assert.rejects(toolboxContractVerify(pdf,{...mockContract([signedRow]),expectedFileSha:'bad'}),/64位/);
await assert.rejects(toolboxContractVerify(pdf,mockContract([{...signedRow,certificateSha256:'bad'}])),/指纹/);
console.log('Contract hash/certificate pin, unsigned and prior-revision distinctions passed (mock transport; pyHanko has independent actual worker tests).');
