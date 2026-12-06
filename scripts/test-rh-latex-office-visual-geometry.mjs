import assert from 'node:assert/strict';
import {test} from 'node:test';
import {inspectOfficeRaster} from '../cloudflare-rh/src/latex-ai-office-visual.js';
import {importOfficeVisualReceipt,officeManifestWithReceipt,matchOfficeVisualCandidate} from '../cloudflare-rh/src/latex-ai-office-visual-receipt.js';
const source={target:'pptx',bytes:1234,sha256:'a'.repeat(64)};
const manifest={schema:'rhmath-office-delivery-v1',artifacts:[source],verification:{visual:'not-verified'},review:{required:true}};
const baseline=pages=>({complete:true,totalPages:pages.length,pages,textSha256:'c'.repeat(64)});
const receipt=(pages,trial={accepted:false,reason:'not-attempted'})=>importOfficeVisualReceipt(JSON.stringify({schema:'rhmath-office-visual-v1',source,baseline:baseline(pages),trial}),manifest);
function raster(width,height,paint){
 const rgba=new Uint8Array(width*height*4).fill(255);
 paint((x,y)=>{const i=(y*width+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=0});
 return inspectOfficeRaster({width,height,rgba});
}
const block=(left,top,w,h,width=100,height=100)=>raster(width,height,set=>{for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++)set(x,y)});
const edge=block(0,20,30,30),safe=block(20,20,30,30),blank=block(0,0,0,0);
test('真实像素统计与候选边缘改善仍可导入，不能认证报告来源',()=>{
 const trial={accepted:true,reason:'edge-risk-reduced',after:baseline([safe]),candidateIdentity:{target:'pptx',bytes:2345,sha256:'b'.repeat(64)}};
 const r=receipt([edge],trial);
 assert.equal(r.trial.accepted,true);assert.equal(r.trust,'user-supplied-unverified');
 assert.equal(officeManifestWithReceipt(manifest,r).verification.visual,'not-verified');
 assert.deepEqual(receipt([blank,safe]).baseline.pages,[blank,safe]);
});
test('墨迹数超过边界框面积时拒绝',()=>{
 assert.throws(()=>receipt([{...safe,bounds:{left:20,top:20,right:20,bottom:20}}]),/墨迹/);
});
test('单个像素不能占据不同坐标的边界框',()=>{
 const pixel=block(20,20,1,1);
 assert.throws(()=>receipt([{...pixel,bounds:{left:20,top:20,right:21,bottom:20}}]),/墨迹/);
 assert.deepEqual(receipt([pixel]).baseline.pages,[pixel]);
});
test('边界框完全位于内区时不得报告边缘墨迹',()=>{
 assert.throws(()=>receipt([{...edge,bounds:safe.bounds}]),/墨迹/);
});
test('边界框触及边缘时不得声称边缘像素为零',()=>{
 assert.throws(()=>receipt([{...safe,bounds:edge.bounds}]),/墨迹/);
});
test('边缘像素与非边缘像素分别不得超出对应区域容量',()=>{
 assert.throws(()=>receipt([{...edge,edgeRatio:1}]),/墨迹/);
 const strip=block(0,20,2,30);
 assert.throws(()=>receipt([{...strip,edgeRatio:0.5}]),/墨迹/);
 assert.deepEqual(receipt([strip]).baseline.pages,[strip]);
});
test('零像素不得携带非零近似覆盖率和虚假边界框',()=>{
 assert.throws(()=>receipt([{...blank,coverage:1e-12,bounds:{left:0,top:0,right:0,bottom:0}}]),/墨迹/);
});
test('伪造的候选边缘改善不得进入试修交付',()=>{
 const trial={accepted:true,reason:'edge-risk-reduced',after:baseline([{...safe,bounds:edge.bounds}]),candidateIdentity:{target:'pptx',bytes:2345,sha256:'b'.repeat(64)}};
 assert.throws(()=>receipt([edge],trial),/墨迹/);
});
test('不同画布尺寸、角点、边缘和随机像素保持兼容',()=>{
 let state=123456;const next=()=>state=(Math.imul(state,1664525)+1013904223)>>>0;
 for(const [w,h] of [[64,64],[250,300],[750,760],[1000,64],[350,500]]){
  const p=raster(w,h,set=>{for(let i=0;i<500;i++)set(next()%w,next()%h);set(0,0);set(w-1,h-1)});
  assert.deepEqual(receipt([p]).baseline.pages,[p]);
 }
});
test('半像素边距舍入兼容两种实现，但不放行其他边距',()=>{
 const tie=block(4,20,1,1,750,760);
 assert.equal(tie.edgeRatio,1);
 assert.deepEqual(receipt([tie]).baseline.pages,[tie]);
 const even={...tie,edgeRatio:0};
 assert.deepEqual(receipt([even]).baseline.pages,[even]);
 const nonTie=block(4,20,1,1,751,760);
 assert.throws(()=>receipt([{...nonTie,edgeRatio:0}]),/墨迹/);
});
test('低覆盖率页面丢失大量墨迹不得被视为改善',()=>{
 const before=block(0,20,10,30),after=block(20,20,5,10);
 assert.equal(before.edgeRisk,true);assert.equal(after.edgeRisk,false);
 assert.equal(before.blank,false);assert.equal(after.blank,false);
 assert.ok(Math.abs(before.coverage-after.coverage)<.035);
 const trial={accepted:true,reason:'edge-risk-reduced',after:baseline([after]),candidateIdentity:{target:'pptx',bytes:2345,sha256:'b'.repeat(64)}};
 assert.throws(()=>receipt([before],trial),/视觉候选未通过指标复核/);
});
test('低覆盖率页面增加大量墨迹不得被视为改善',()=>{
 const after=block(20,20,10,30);
 const risky=block(0,20,2,25);
 assert.equal(risky.edgeRisk,true);
 const trial={accepted:true,reason:'edge-risk-reduced',after:baseline([after]),candidateIdentity:{target:'pptx',bytes:2345,sha256:'b'.repeat(64)}};
 assert.throws(()=>receipt([risky],trial),/视觉候选未通过指标复核/);
});
test('有限覆盖率变化的真实边缘改善仍可导入',()=>{
 const before=block(0,20,10,30),after=block(20,20,9,30);
 const trial={accepted:true,reason:'edge-risk-reduced',after:baseline([after]),candidateIdentity:{target:'pptx',bytes:2345,sha256:'b'.repeat(64)}};
 assert.equal(receipt([before],trial).trial.accepted,true);
});

// A report is bound to one unique current artifact, even in multi-format delivery.
const three={...manifest,generation:'browser',artifacts:[{target:'docx',bytes:10,sha256:'d'.repeat(64),path:'document.docx'},{target:'xlsx',bytes:20,sha256:'e'.repeat(64),path:'document.xlsx'},{...source,path:'document.pptx'}],verification:{visual:'not-verified',spreadsheetRecalculation:'not-verified'},review:{required:true,reasons:['office-render-not-verified','office-recalculation-not-verified']}};
const makeReport=(s,m=three)=>importOfficeVisualReceipt(JSON.stringify({schema:'rhmath-office-visual-v1',source:s,baseline:baseline([safe]),trial:{accepted:false,reason:'not-attempted'}}),m);
const currentReceipt=makeReport(source);
test('重复同格式摘要不能绑定视觉报告',()=>assert.throws(()=>makeReport(source,{...three,artifacts:[source,source]})));
test('不同摘要的同格式成果也不得产生歧义',()=>assert.throws(()=>makeReport(source,{...three,artifacts:[source,{...source,sha256:'b'.repeat(64)}]})));
test('与文件类型不一致的交付路径拒绝视觉报告',()=>assert.throws(()=>makeReport(source,{...three,artifacts:[{...source,path:'document.docx'}]})));
test('其他格式的无效身份不得进入当前视觉清单',()=>assert.throws(()=>makeReport(source,{...three,artifacts:[source,{target:'docx',bytes:0,sha256:'d'.repeat(64)}]})));
test('重复格式清单不得通过已导入报告绕过绑定检查',()=>assert.throws(()=>officeManifestWithReceipt({...three,artifacts:[source,source]},currentReceipt)));
test('其他文件的过期视觉报告不得随当前报告写入',()=>{
 const old=makeReport(three.artifacts[0]);
 assert.throws(()=>officeManifestWithReceipt({...three,visualReports:[{...old,source:{...old.source,sha256:'f'.repeat(64)}}]},currentReceipt));
});
test('已有重复视觉报告不得继续合并',()=>{
 const old=makeReport(three.artifacts[0]);
 assert.throws(()=>officeManifestWithReceipt({...three,visualReports:[old,old]},currentReceipt));
});
test('三格式报告累计合并并保留所有复核原因和文件身份',()=>{
 const original=JSON.stringify(three);
 let m=three;
 for(const a of three.artifacts)m=officeManifestWithReceipt(m,makeReport(a,m));
 assert.deepEqual(m.visualReports.map(r=>r.source.target),['docx','xlsx','pptx']);
 assert.deepEqual(m.artifacts,three.artifacts);assert.deepEqual(m.review,three.review);assert.deepEqual(m.verification,three.verification);
 m=officeManifestWithReceipt(m,currentReceipt);assert.equal(m.visualReports.length,3);
 assert.equal(JSON.stringify(three),original);
});


// Imported evidence must remain allowlisted even if passed through another caller.
import {createHash} from 'node:crypto';
const candidateBytes=new Uint8Array([80,75,3,4,9,8,7]);
const candidateHash=createHash('sha256').update(candidateBytes).digest('hex');
const candidateFile={name:'layout.pptx',size:candidateBytes.length,arrayBuffer:async()=>candidateBytes.buffer.slice(0)};
const acceptedReceipt=()=>receipt([edge],{accepted:true,reason:'edge-risk-reduced',after:baseline([safe]),candidateIdentity:{target:'pptx',bytes:candidateBytes.length,sha256:candidateHash}});
const verifiedFields={candidateFileVerified:true,candidateVerification:'byte-identity-only',candidateContent:'not-verified'};
test('合并入口重新核验已导入报告的页面数据',()=>{
 const r=structuredClone(currentReceipt);r.baseline.pages[0].coverage=1;
 assert.throws(()=>officeManifestWithReceipt(three,r),/指标/);
});
test('合并入口拒绝稀疏页面数组',()=>{
 const r=structuredClone(currentReceipt);delete r.baseline.pages[0];
 assert.throws(()=>officeManifestWithReceipt(three,r),/指标/);
});
test('合并入口清除未经允许的本地路径与任意字段',()=>{
 const r=structuredClone(currentReceipt);r.privatePath='/private/report';r.trial.secret='private-token';r.baseline.pages[0].rawText='private-text';
 assert.deepEqual(officeManifestWithReceipt(three,r).visualReports[0],currentReceipt);
});
test('累计报告也重新执行字段白名单',()=>{
 const prior=structuredClone(makeReport(three.artifacts[0]));prior.privatePath='/private/report';
 const out=officeManifestWithReceipt({...three,visualReports:[prior]},currentReceipt);
 assert.deepEqual(out.visualReports[0],makeReport(three.artifacts[0]));
});
test('未进行实际字节核验的候选标记不得进入清单',()=>{
 const r=acceptedReceipt(),fake={...r,trial:{...r.trial,...verifiedFields}};
 assert.equal(officeManifestWithReceipt(three,fake).visualReports[0].trial.candidateFileVerified,false);
});
test('真实 SHA256 候选匹配可以保留本次证据',async()=>{
 const r=await matchOfficeVisualCandidate(candidateFile,acceptedReceipt());
 const out=officeManifestWithReceipt(three,r);
 assert.equal(out.visualReports[0].trial.candidateFileVerified,true);
 assert.equal(out.visualReports[0].trial.candidateVerification,'byte-identity-only');
 const merged=officeManifestWithReceipt(out,makeReport(three.artifacts[0]));
 assert.equal(merged.visualReports.find(v=>v.source.target==='pptx').trial.candidateFileVerified,true);
 assert.equal(merged.verification.visual,'not-verified');
});
test('序列化报告不继承当前会话的实际候选匹配证据',async()=>{
 const r=await matchOfficeVisualCandidate(candidateFile,acceptedReceipt());
 const clone=JSON.parse(JSON.stringify(r));
 assert.equal(officeManifestWithReceipt(three,clone).visualReports[0].trial.candidateFileVerified,false);
});
test('实际候选核验后的报告及其嵌套内容不可修改',async()=>{
 const r=await matchOfficeVisualCandidate(candidateFile,acceptedReceipt());
 assert.throws(()=>{r.trial.candidateIdentity.sha256='f'.repeat(64)},TypeError);
 assert.throws(()=>{r.baseline.pages[0].coverage=1},TypeError);
});
test('合并返回报告独立于调用者对象',()=>{
 const r=structuredClone(currentReceipt);const out=officeManifestWithReceipt(three,r);
 r.baseline.pages[0].coverage=1;
 assert.equal(out.visualReports[0].baseline.pages[0].coverage,safe.coverage);
});
test('候选匹配入口拒绝不合法的试修报告',async()=>{
 const r=structuredClone(acceptedReceipt());r.trial.after=r.baseline;
 await assert.rejects(matchOfficeVisualCandidate(candidateFile,r),/视觉候选未通过/);
});
