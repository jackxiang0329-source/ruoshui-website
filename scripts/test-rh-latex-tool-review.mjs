import assert from 'node:assert/strict';
import {test} from 'node:test';
import {toolReviewReasons} from '../cloudflare-rh/src/latex-ai-tool-review.js';
const cases=[
 ['无计算任务',undefined,[]],
 ['空计划',{planning:'empty'},[]],
 ['成功且一致',{planning:'completed',numericConsistent:3},[]],
 ['计划无效',{planning:'invalid'},['tool-planning-invalid']],
 ['失败',{failed:2},['tool-failed']],
 ['未解决',{unresolved:1},['tool-unresolved']],
 ['独立核验不一致，即使没有失败标记',{failed:0,numericInconsistent:1},['numeric-inconsistent']],
 ['独立核验缺失，即使计算成功',{numericConsistent:2,numericNotChecked:1},['numeric-not-checked']],
 ['多项原因保留顺序',{planning:'invalid',failed:1,unresolved:1,numericInconsistent:1,numericNotChecked:1},['tool-planning-invalid','tool-failed','tool-unresolved','numeric-inconsistent','numeric-not-checked']],
 ['零计数和非法计数不冒充真实计数',{failed:0,unresolved:-1,numericInconsistent:'1',numericNotChecked:1.5},[]]
];
for(const [name,tools,reasons] of cases)test(name,()=>assert.deepEqual(toolReviewReasons(tools),reasons));

import {summarizeVisualEvidence} from '../cloudflare-rh/src/latex-ai-visual-coverage.js';
const audit={totalPages:2,checkedPages:2};
const ok=page=>({page,status:'ok',note:'private note'});
const visual=rows=>({totalPages:2,rows});
test('视觉未请求且无报告，不额外标记',()=>assert.deepEqual(summarizeVisualEvidence(audit,null),{manifest:{status:'not-completed'},reasons:[]}));
test('视觉已请求但无报告，必须复核',()=>assert.deepEqual(summarizeVisualEvidence(audit,null,true).reasons,['visual-incomplete']));
test('单页抽查正常不能视为全页通过',()=>{
 const r=summarizeVisualEvidence(audit,visual([ok(1)]),true);
 assert.deepEqual(r.reasons,['visual-sampled']);assert.equal(r.manifest.coverage,'partial');assert.equal(r.manifest.checkedPages,1);
 assert.equal(JSON.stringify(r).includes('private note'),false);
});
test('全页正常仅说明视觉覆盖完整',()=>{
 const r=summarizeVisualEvidence(audit,visual([ok(2),ok(1)]),true);
 assert.deepEqual(r.reasons,[]);assert.equal(r.manifest.coverage,'complete');assert.equal(r.manifest.checkedPages,2);
});
test('抽样异常同时记录覆盖不足和视觉复核',()=>assert.deepEqual(summarizeVisualEvidence(audit,visual([{page:1,status:'review'}])).reasons,['visual-sampled','visual-review']));
test('完整覆盖仍可能存在不确定项',()=>assert.deepEqual(summarizeVisualEvidence(audit,visual([ok(1),{page:2,status:'uncertain'}])).reasons,['visual-review']));
test('未知视觉状态降级为不确定，不泄露原始状态',()=>{
 const r=summarizeVisualEvidence(audit,visual([{page:1,status:'secret'},ok(2)]));
 assert.equal(r.manifest.pages[0].status,'uncertain');assert.deepEqual(r.reasons,['visual-review']);assert.equal(JSON.stringify(r).includes('secret'),false);
});
for(const [name,bad] of [['重复页',visual([ok(1),ok(1)])],['越界页',visual([ok(3)])],['错误页数',{totalPages:3,rows:[ok(1)]}],['空列表',visual([])],['非数组',visual({0:ok(1),length:1})],['空条目',visual([null])],['稀疏数组',visual(Array(1))]])test(name+'不生成虚假视觉清单',()=>assert.deepEqual(summarizeVisualEvidence(audit,bad,true),{manifest:{status:'not-completed'},reasons:['visual-incomplete']}));
test('结构页数无效时不接受视觉报告',()=>assert.deepEqual(summarizeVisualEvidence({totalPages:2,checkedPages:3},visual([ok(1)]),true).reasons,['visual-incomplete']));

import {createDeliveryManifest,deliveryReviewReasons,deliveryNeedsReview} from '../cloudflare-rh/src/latex-ai-delivery.js';
{
const sha256='a'.repeat(64), compileEvidence={requiresReview:false,warnings:[]},audit={totalPages:2,checkedPages:2,needsReview:false};
const base={main:'main.tex',engine:'xelatex',pdf:{path:'document.pdf',bytes:100,sha256},files:[{path:'main.tex',bytes:20,sha256}],compileEvidence,audit};
const cases=[
 ['正常编译与结构检查',{},'checked','checked',[]],
 ['编译证据缺失',{compileEvidence:null},'not-verified','checked',['compile-review']],
 ['编译警告不得标记已检查',{compileEvidence:{requiresReview:false,warnings:['overflow']}},'review','checked',['compile-review']],
 ['编译复核状态缺失',{compileEvidence:{warnings:[]}},'review','checked',['compile-review']],
 ['编译警告字段缺失',{compileEvidence:{requiresReview:false}},'review','checked',['compile-review']],
 ['编译警告字段类型不合法',{compileEvidence:{requiresReview:false,warnings:'secret'}},'review','checked',['compile-review']],
 ['编译明确要求复核',{compileEvidence:{requiresReview:true,warnings:[]}},'review','checked',['compile-review']],
 ['结构检查缺失',{audit:null},'checked','not-completed',['structural-incomplete']],
 ['结构复核状态缺失',{audit:{totalPages:2,checkedPages:2}},'checked','review',['structural-review']],
 ['结构复核状态不是布尔值',{audit:{...audit,needsReview:0}},'checked','review',['structural-review']],
 ['结构覆盖不全',{audit:{...audit,checkedPages:1}},'checked','review',['structural-review']],
 ['结构页码统计不合法',{audit:{...audit,checkedPages:3}},'checked','not-completed',['structural-incomplete']],
 ['多项证据同时异常',{compileEvidence:{requiresReview:false,warnings:['overflow']},audit:{totalPages:2,checkedPages:2}},'review','review',['compile-review','structural-review']]
];
for(const [name,change,logStatus,structureStatus,reasons] of cases)test(name,()=>{
 const input={...base,...change},manifest=createDeliveryManifest(input);
 assert.equal(manifest.compile.logReview,logStatus);
 assert.equal(manifest.structuralAudit.status,structureStatus);
 assert.equal(manifest.compile.warningCount,Array.isArray(input.compileEvidence?.warnings)?input.compileEvidence.warnings.length:0);
 assert.deepEqual(manifest.review.reasons,reasons);
 assert.deepEqual(deliveryReviewReasons(input),reasons);
 assert.equal(deliveryNeedsReview(input),reasons.length>0);
 assert.equal(manifest.verification.mathematicalCorrectness,'not-verified');
 assert.equal(JSON.stringify(manifest).includes('secret'),false);
});
}


import {createHash} from 'node:crypto';
import {digestDeliveryFile,createOfficeDeliveryManifest} from '../cloudflare-rh/src/latex-ai-delivery.js';
{
 const sha256='a'.repeat(64),pdf={path:'document.pdf',bytes:100,sha256};
 const source={path:'main.tex',bytes:20,sha256},base={main:'main.tex',engine:'xelatex',pdf,files:[source]};
 const hash=b=>new Uint8Array(createHash('sha256').update(b).digest());
 const hex=b=>createHash('sha256').update(b).digest('hex');
 test('PDF 交付清单拒绝空文件',()=>assert.throws(()=>createDeliveryManifest({...base,pdf:{...pdf,bytes:0}}),/PDF/));
 test('PDF 交付清单拒绝不对应的路径',()=>assert.throws(()=>createDeliveryManifest({...base,pdf:{...pdf,path:'old.pdf'}}),/PDF/));
 test('PDF 交付清单拒绝缺少文件摘要',()=>assert.throws(()=>createDeliveryManifest({...base,pdf:null}),/PDF/));
 test('PDF 交付清单保留正常文件身份',()=>assert.deepEqual(createDeliveryManifest(base).pdf,pdf));
 test('摘要使用实际子数组而非整个底层缓冲区',async()=>{
  const data=new Uint8Array([9,1,2,3,9]).subarray(1,4);
  assert.deepEqual(await digestDeliveryFile('main.tex',data),{path:'main.tex',bytes:3,sha256:hex(data)});
 });
 test('摘要过程中原始字节被异步修改时拒绝',async()=>{
  const data=new Uint8Array([1,2,3]);
  await assert.rejects(digestDeliveryFile('main.tex',data,async snapshot=>{const result=hash(snapshot);await Promise.resolve();data[0]=9;return result}),/字节已变化/);
 });
 test('摘要过程中原始 Node Buffer 被修改时拒绝',async()=>{
  const data=Buffer.from([1,2,3]);
  await assert.rejects(digestDeliveryFile('main.tex',data,async snapshot=>{const result=hash(snapshot);data[0]=9;return result}),/字节已变化/);
 });
 test('摘要过程中原始缓冲区被转移时拒绝',async()=>{
  const data=new Uint8Array([1,2,3]);
  await assert.rejects(digestDeliveryFile('main.tex',data,async snapshot=>{const result=hash(snapshot);structuredClone(data.buffer,{transfer:[data.buffer]});return result}),/字节已变化/);
 });
 test('零长度依赖摘要仍合法',async()=>assert.equal((await digestDeliveryFile('empty.tex',new Uint8Array())).sha256,hex(new Uint8Array())));
 const artifact={target:'docx',name:'document.docx',local:true,bytes:new Uint8Array([80,75,3,4,1]),evidence:{scope:'generated-parts-relationships',roundTrip:true,parts:3,relationships:1}};
 test('Office 交付清单拒绝非 ZIP 文件伪装',async()=>assert.rejects(createOfficeDeliveryManifest([{...artifact,bytes:new Uint8Array([1,2,3,4,5])}]),/Office 交付证据/));
 test('Office 交付清单保留原生 ZIP 头部的摘要',async()=>{
  const r=await createOfficeDeliveryManifest([artifact]);
  assert.equal(r.artifacts[0].sha256,hex(artifact.bytes));
  assert.equal(r.verification.officeClient,'not-verified');
 });
}

import {jointOfficeBundle} from '../cloudflare-rh/src/latex-ai-joint-bundle.js';
{
 const hash=b=>createHash('sha256').update(b).digest('hex');
 const makeJoint=async(buffer=false)=>{
  const files=['docx','xlsx'].map((target,i)=>({target,name:'document.'+target,local:true,bytes:buffer?Buffer.from([80,75,3,4,i]):new Uint8Array([80,75,3,4,i]),evidence:{scope:'generated-parts-relationships',roundTrip:true,parts:3,relationships:1}}));
  return {files,manifest:await createOfficeDeliveryManifest(files)};
 };
 const pdfBytes=()=>new TextEncoder().encode('%PDF-1.7\nfixture\n%%EOF\n');
 const report=result=>JSON.parse(new TextDecoder().decode(result.entries['office-delivery.json'])).jointPublication;
 test('联合交付必须明确 PDF 状态',async()=>assert.rejects(jointOfficeBundle(await makeJoint()),/PDF 状态/));
 test('完整联合交付不得缺少 PDF 字节',async()=>assert.rejects(jointOfficeBundle(await makeJoint(),{pdfStatus:'produced'}),/PDF 字节/));
 test('完整联合交付不得使用无效 PDF 头',async()=>assert.rejects(jointOfficeBundle(await makeJoint(),{pdfStatus:'produced',pdf:new Uint8Array(20)}),/PDF 字节/));
 test('部分交付不得包含 PDF 字节',async()=>assert.rejects(jointOfficeBundle(await makeJoint(),{pdfStatus:'not-produced',pdf:pdfBytes()}),/部分交付/));
 test('完整联合交付绑定实际 PDF 摘要及大小',async()=>{
  const pdf=pdfBytes(),r=await jointOfficeBundle(await makeJoint(),{pdfStatus:'produced',pdf,repairRounds:1});
  const expected={path:'document.pdf',bytes:pdf.length,sha256:hash(pdf)};
  assert.deepEqual(r.pdfArtifact,expected);assert.deepEqual(report(r).pdfArtifact,expected);
  assert.equal(report(r).partial,false);assert.equal(report(r).crossFormatConsistency,'not-verified');
  assert.equal(r.size,Object.values(r.entries).reduce((n,b)=>n+b.length,0));assert.equal(Object.hasOwn(r.entries,'document.pdf'),false);
 });
 test('Office 部分交付明确记录不存在 PDF',async()=>{
  const r=await jointOfficeBundle(await makeJoint(),{pdfStatus:'not-produced'});
  assert.equal(r.pdfArtifact,null);assert.equal(report(r).pdfArtifact,null);assert.equal(report(r).partial,true);
 });
 test('Buffer 交付字节与原始缓冲区分离',async()=>{
  const joint=await makeJoint(true),r=await jointOfficeBundle(joint,{pdfStatus:'not-produced'});
  joint.files[0].bytes[4]=9;assert.equal(r.entries['document.docx'][4],0);
 });
 test('Office 文件内容已变时拒绝打包',async()=>{
  const joint=await makeJoint();joint.files[0].bytes[4]=9;
  await assert.rejects(jointOfficeBundle(joint,{pdfStatus:'not-produced'}),/摘要已变化/);
 });
 test('重复或缺失 Office 摘要不得冒充完整成果',async()=>{
  const joint=await makeJoint();joint.manifest.artifacts[1]=joint.manifest.artifacts[0];
  await assert.rejects(jointOfficeBundle(joint,{pdfStatus:'not-produced'}),/清单与文件不匹配/);
 });
 test('Office 异步摘要期间 PDF 内容变化时拒绝交付',async()=>{
  const pdf=pdfBytes(),joint=await makeJoint();let calls=0;
  await assert.rejects(jointOfficeBundle(joint,{pdfStatus:'produced',pdf,digest:async b=>{const h=new Uint8Array(createHash('sha256').update(b).digest());if(++calls===2)pdf[10]=90;return h}}),/PDF 摘要已变化/);
 });
 test('任务快照失效时拒绝联合交付',async()=>{
  const joint=await makeJoint();let calls=0;
  await assert.rejects(jointOfficeBundle(joint,{pdfStatus:'produced',pdf:pdfBytes(),assertCurrent:()=>{if(++calls===3)throw Error('stale')}}),/stale/);
 });
}

import './test-rh-latex-office-statistics-stability.mjs';

import './test-rh-latex-office-statistics-edges.mjs';

import './test-rh-latex-office-aggregate.mjs';

for(const target of ['docx','xlsx','pptx'])test('Office 客户端重算证据与实际格式对应 '+target,async()=>{
 const artifact={target,name:'document.'+target,local:true,bytes:new Uint8Array([80,75,3,4,1]),evidence:{scope:'generated-parts-relationships',roundTrip:true,parts:3,relationships:1}};
 const report=await createOfficeDeliveryManifest([artifact]);
 assert.equal(report.verification.spreadsheetRecalculation,target==='xlsx'?'not-verified':'not-applicable');
 assert.equal(report.review.reasons.includes('office-recalculation-not-verified'),target==='xlsx');
 assert.equal(report.review.required,true);
});

import './test-rh-latex-office-relationship-types.mjs';

import './test-rh-latex-office-download.mjs';

import './test-rh-latex-joint-download-snapshot.mjs';

import './test-rh-latex-office-download-controls.mjs';

import './test-rh-latex-exact-polynomial.mjs';

import './test-rh-latex-number-theory.mjs';
import './test-rh-latex-number-theory-routing.mjs';

import './test-rh-latex-exact-matrix.mjs';

import './test-rh-latex-exact-jordan.mjs';

import './test-rh-latex-rational-roots.mjs';

import './test-rh-latex-exact-ode.mjs';

import './test-rh-latex-forced-ode.mjs';

import './test-rh-latex-matrix-exponential.mjs';

import './test-rh-latex-laplace.mjs';

import './test-rh-latex-multivariate.mjs';

import './test-rh-latex-constrained.mjs';

import './test-rh-latex-multivariate-taylor.mjs';

import './test-rh-latex-signal.mjs';

import './test-rh-latex-probability.mjs';

import './test-rh-latex-markov.mjs';

import './test-rh-latex-ctmc.mjs';

import './test-rh-latex-continuous-probability.mjs';

import './test-rh-latex-inference.mjs';

import './test-rh-latex-real-roots.mjs';

import './test-rh-latex-sign-analysis.mjs';

import './test-rh-latex-rational-calculus.mjs';

import './test-rh-latex-rational-integral.mjs';

import './test-rh-latex-rational-analysis.mjs';

import './test-rh-latex-groebner.mjs';

import './test-rh-latex-algebraic-systems.mjs';

import './test-rh-latex-certified-numerics.mjs';

import './test-rh-latex-advanced-math.mjs';

import './test-rh-latex-polynomial-pde.mjs';

import './test-rh-latex-math-console.mjs';

import './test-rh-latex-numerical-geometry.mjs';

import './test-rh-latex-advanced-systems.mjs';

import './test-rh-latex-approximation.mjs';

import './test-rh-latex-math-input.mjs';

import './test-rh-latex-research.mjs';
