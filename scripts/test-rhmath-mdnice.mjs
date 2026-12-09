import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {themeHtml,validateOrigin,safeRasterData,safeArticleLink,safeDiagramSource,prepareAiSnapshot,aiSnapshotMatches,buildAiRequest,parseAiCompletion,applyAiSnapshot,recoverySnapshot,findEditorText,replaceEditorText,editorStats,editorSnippet,parseDataChart,renderDataChart,insertionSnapshot,commitInsertion} from '../cloudflare-rh/public/toolbox/mdnice-core.js';
test('separate origin must be explicit, HTTPS and credential-free',()=>{
 const main='https://rhmath.pages.dev';
 assert.equal(validateOrigin({enabled:true,origin:'https://editor.example.org'},main),'https://editor.example.org/');
 for(const origin of [main,'https://editor.example.org/path','https://editor.example.org/?x=1','https://a:b@editor.example.org','javascript:alert(1)','http://editor.example.org','https://editor.example.org:123'])assert.equal(validateOrigin({enabled:true,origin},main),null);
 assert.equal(validateOrigin({enabled:false,origin:'https://editor.example.org'},main),null);
});
test('all eight themes export inline styles without active external resources',()=>{
 for(const t of ['classic','blue','ink','green','warm','purple','slate','rose']){const s=themeHtml('<h2>标题</h2><p>&lt;script&gt;</p><table><tr><td>1</td></tr></table>',t);assert.match(s,/<h2 style="/);assert.match(s,/<td style="/);assert.match(s,/&lt;script&gt;/);assert.doesNotMatch(s,/<script|https?:\/\//)}
 assert.throws(()=>themeHtml('x','constructor'));
});
test('entry and upstream are fail closed by default',()=>{
 const p='cloudflare-rh/public/toolbox/';
 assert.deepEqual(JSON.parse(readFileSync(p+'mdnice-config.json','utf8')),{enabled:false,origin:null});
 assert.match(readFileSync(p+'mdnice.html','utf8'),/src="\/toolbox\/mdnice.js"/);
});

test('bounded theme properties are inlined, not arbitrary CSS',()=>{
 const s=themeHtml('<h1>测试</h1><p>正文</p>','classic',{accent:'#123456',font:20,line:2,width:750});
 assert.match(s,/color:#123456/);assert.match(s,/font:20px\/2/);assert.match(s,/max-width:750px/);
 assert.throws(()=>themeHtml('x','classic',{accent:'red;url(https://x)',font:16,line:1.8,width:680}));
});

test('image data allowlist and article URL scheme validation',()=>{
 assert.equal(safeRasterData('data:image/png;base64,AAAA'),'data:image/png;base64,AAAA');
 for(const v of ['https://example.org/a.png','data:image/svg+xml;base64,AAAA','data:image/png;base64,AAAA" onerror="x','data:image/png;base64,'+'A'.repeat(36001)])assert.equal(safeRasterData(v),null);
 assert.equal(safeArticleLink('https://example.org/a'),'https://example.org/a');
 for(const v of ['javascript:alert(1)','data:text/html,a','https://a:b@example.org','//example.org','file:///x'])assert.equal(safeArticleLink(v),null);
 assert.match(themeHtml('<p>image</p>','classic'),/img-src data:/);
});

test('backup import and SVG controls remain connected',()=>{
 const p='cloudflare-rh/public/toolbox/';
 const html=readFileSync(p+'mdnice.html','utf8'),js=readFileSync(p+'mdnice.js','utf8');
 for(const id of ['backupFile','formulaSource','formulaRun','formulaDownload','formulaPreview'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/\$\('backupFile'\)\.onchange=/);
 assert.match(js,/mergeBackup\(library,imported,id\)/);
 assert.match(js,/import\('\.\/mdnice-formula\.js'\)/);
});

test('scoped CSS is inlined only into approved article tags',()=>{
 const base={accent:'',font:16,line:1.8,width:680};
 const html=themeHtml('<h2>正文</h2><a href="https://example.org">链接</a>','classic',{...base,css:'h2 { color: #123456; font-size: 24px; } a { text-decoration: underline; }'});
 assert.match(html,/<h2 style="[^"]*color:#123456;font-size:24px/);
 assert.match(html,/<a href="https:\/\/example.org" style="text-decoration:underline"/);
 for(const css of ['body {color:#fff}','p {background:url(https://x)}','p {position:fixed}','p {color:#fff!important}','p, h1 {color:#fff}','@import "x";','p {font-size:1000px}'])assert.throws(()=>themeHtml('<p>x</p>','classic',{...base,css}));
});

test('Mermaid subset canonicalization rejects active or unbounded input',()=>{
 assert.equal(safeDiagramSource('flowchart TD\nA[开始] --> B{判断}'),'flowchart TD\nrhnode_A["开始"] --> rhnode_B{"判断"}');
 for(const source of ['flowchart TD\nclick A href "https://x"','flowchart TD\nA[<img>]','flowchart TD\nA --> B --> C','flowchart TD\n%%{init:{}}%%','sequenceDiagram\nA->B','flowchart TD\nA[https://x]','flowchart TD\n'+Array.from({length:41},(_,i)=>'A'+i+'[节点]').join('\n')])assert.throws(()=>safeDiagramSource(source));
});

test('project snapshot integration reuses shared store and registration APIs',()=>{
 const p='cloudflare-rh/public/toolbox/',html=readFileSync(p+'mdnice.html','utf8'),js=readFileSync(p+'mdnice.js','utf8');
 for(const id of ['projectRefresh','projectSelect','projectRegister','projectSnapshot','assetSelect','assetInsert','assetDelete'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/import\('\.\.\/research-project-store\.mjs'\)/);
 assert.match(js,/prepareProjectSourceRegistration\(project,\[file\]\)/);
 assert.match(js,/commitProject\(db,project\.id,prepared\.revision,prepared\.command\)/);
 assert.match(js,/projectSnapshot=\{body,name\}/);
 assert.doesNotMatch(js,/fetch\([^)]*project/);
});

test('hosted AI only edits explicit immutable text snapshots',()=>{
 const original='前文 ABC 后文',snapshot=prepareAiSnapshot('a',original,3,6,'selection');
 assert.equal(snapshot.text,'ABC');assert.ok(aiSnapshotMatches(snapshot,'a',original));
 const request=buildAiRequest(snapshot,'format','rhmath-auto');
 assert.equal(request.model,'rhmath-auto');assert.equal(request.stream,false);
 assert.match(request.messages[1].content,/\{"text":"ABC"\}/);assert.doesNotMatch(request.messages[1].content,/前文|后文/);
 const result=parseAiCompletion({model:'actual-route',choices:[{message:{content:'DEF'},finish_reason:'stop'}]});
 assert.equal(applyAiSnapshot(snapshot,result,'a',original),'前文 DEF 后文');
 assert.throws(()=>applyAiSnapshot(snapshot,result,'b',original));
 assert.throws(()=>applyAiSnapshot(snapshot,result,'a',original+'!'));
 const partial=parseAiCompletion({model:'actual-route',choices:[{message:{content:'DEF'},finish_reason:'length'}]});
 assert.throws(()=>applyAiSnapshot(snapshot,partial,'a',original));
 assert.throws(()=>prepareAiSnapshot('a','![图](data:image/png;base64,AAAA)',0,1,'document'));
 assert.throws(()=>prepareAiSnapshot('a','x'.repeat(6001),0,1,'document'));
 assert.throws(()=>buildAiRequest(snapshot,'format','unregistered'));
 assert.throws(()=>parseAiCompletion({model:'x',choices:[{message:{content:'x'},finish_reason:'tool_calls'}]}));
});

test('AI controls use fixed pilot paths, no automatic send or stored token',()=>{
 const p='cloudflare-rh/public/toolbox/',html=readFileSync(p+'mdnice.html','utf8'),js=readFileSync(p+'mdnice.js','utf8');
 for(const id of ['aiCheck','aiToken','aiPrepare','aiConsent','aiSend','aiCancel','aiApply','aiAnswer'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/\$\('aiSend'\)\.onclick=async/);
 assert.match(js,/fetch\('\/api\/ai\/v1\/chat\/completions'/);
 assert.match(js,/applyAiSnapshot\(aiDraft,aiResult,library\.active,source\.value\)/);
 assert.match(js,/aiActive\?\.abort\(\);\$\('aiToken'\)\.value=''/);
 assert.doesNotMatch(js,/localStorage\.[^(]*\([^;\n]*aiToken/);
});

test('private sync is explicit and conditionally writes fixed same-origin routes',()=>{
 const p='cloudflare-rh/public/toolbox/',html=readFileSync(p+'mdnice.html','utf8'),js=readFileSync(p+'mdnice.js','utf8');
 for(const id of ['syncCheck','syncToken','syncRead','syncPush','syncClear'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(js,/fetch\('\/api\/mdnice\/v1\/'\+path/);
 assert.match(js,/'If-None-Match':'\*'/);assert.match(js,/'If-Match':version/);
 assert.match(js,/if\(r\.status===412\)/);assert.match(js,/mergeBackup\(library,raw,id\)/);
});

test('literal editor operations preserve source and bound output',()=>{
 assert.equal(findEditorText('a.a.a','.',4),1);
 assert.equal(findEditorText('甲乙甲','甲',1),2);
 assert.equal(findEditorText('甲','乙',0),-1);
 assert.deepEqual(replaceEditorText('a.a','.', '$&',0,0,true),{body:'a$&a',count:1,start:0,end:0});
 assert.equal(replaceEditorText('甲乙','甲','',0,1).body,'乙');
 assert.throws(()=>replaceEditorText('甲乙','甲','丙',1,2));
 assert.throws(()=>replaceEditorText('x'.repeat(50000),'x','xx',0,0,true));
 assert.deepEqual(editorStats('甲😀\n乙'),{characters:4,nonSpace:3,lines:2});
 const table=editorSnippet('原文',0,2,'table');assert.equal(table.start,2);assert.match(table.text,/\| 列1 \|/);
 const bold=editorSnippet('甲',0,1,'bold');assert.equal(bold.text,'**甲**');assert.equal(bold.selectStart,2);
 assert.throws(()=>editorSnippet('x',0,1,'unknown'));
});

test('sequence grammar permits declared participants and bounded messages only',()=>{
 const source='sequenceDiagram\nparticipant A as 用户\nparticipant B as 服务\nA->>B: 请求\nB-->>A: 响应';
 assert.equal(safeDiagramSource(source),'sequenceDiagram\nparticipant rhseq_A as 用户\nparticipant rhseq_B as 服务\nrhseq_A->>rhseq_B: 请求\nrhseq_B-->>rhseq_A: 响应');
 for(const bad of ['sequenceDiagram\nA->>B: 请求','sequenceDiagram\nparticipant A\nparticipant A\nA->>A: 请求','sequenceDiagram\nparticipant A\nA->>A: <script>','sequenceDiagram\nparticipant A\nA->>A: https://x','sequenceDiagram\nparticipant A\nactivate A','sequenceDiagram\nparticipant A\n'+Array.from({length:41},()=> 'A->>A: 请求').join('\n')])assert.throws(()=>safeDiagramSource(bad));
});

test('emergency recovery keeps live draft even when normal library validation fails',()=>{
 const library={active:'a',docs:[{id:'a',body:'已保存原文'}],unrecognized:'保留'};
 const draft={title:'标题',folder:'文件夹',body:'未保存原稿',theme:'classic',style:{font:16},publish:{profile:'csdn',toc:true}};
 const out=JSON.parse(recoverySnapshot(library,draft,'storage-conflict'));
 assert.equal(out.format,'rhmath-mdnice-recovery-v1');
 assert.deepEqual(out.library,library);assert.equal(out.draft.body,'未保存原稿');assert.equal(out.draft.id,'a');
 assert.equal(out.reason,'storage-conflict');
 assert.throws(()=>recoverySnapshot(library,{body:1}));
});

test('formula SVG generation is queued and bounded',()=>{
 const src=readFileSync('cloudflare-rh/public/toolbox/mdnice-formula.js','utf8');
 assert.match(src,/state\.count>12000\|\|depth>80/);
 assert.match(src,/4096\/view\[2\],4096\/view\[3\]/);
 assert.match(src,/queue\.then\(\(\)=>renderFormulaSvgInternal/);
 assert.match(src,/queue=task\.catch/);
});

test('formula PNG output is bounded and clipboard preserves alternatives',()=>{
 const src=readFileSync('cloudflare-rh/public/toolbox/mdnice-formula.js','utf8');
 const ui=readFileSync('cloudflare-rh/public/toolbox/mdnice.js','utf8');
 assert.match(src,/2048\/w,2048\/h,Math\.sqrt\(2000000\/\(w\*h\)\)/);
 assert.match(src,/URL\.revokeObjectURL\(url\)/);
 assert.match(src,/format==='png'\?await formulaPng/);
 assert.match(src,/img\.alt\|\|'\[图片\]'/);
 assert.match(ui,/import \{articleClipboardText(?:,[A-Za-z]+)*\} from '\.\/mdnice-formula\.js'/);
 assert.match(ui,/\$\('batchFormat'\)\.onchange=invalidateBatch/);
});

test('native charts are bounded deterministic SVG with accessible data',()=>{
 const pie='rh-pie\ntitle 实验分组\n甲: 3\n乙: 1\n丙: 0',bar='rh-bar\n甲: 0\n乙: 1.25\n丙: 1000000';
 assert.equal(parseDataChart(pie).total,4);
 assert.match(renderDataChart(pie),/75\.0%/);
 assert.match(renderDataChart('rh-pie\n唯一: 1'),/<circle/);
 assert.match(renderDataChart(bar),/width="260\.000"/);
 assert.match(renderDataChart(bar),/<desc id="chart-desc">/);
 assert.equal(renderDataChart(bar),renderDataChart(bar));
 for(const bad of ['rh-pie\n甲: 0','rh-bar\n甲: -1','rh-bar\n<script>: 2','rh-pie\n甲: 1\n甲: 2','rh-bar\n甲: 1000001','rh-pie\n甲: 1e3'])assert.throws(()=>parseDataChart(bad));
});

test('publish diagnostics are local and source renderer marks blocked images and invalid formulas',()=>{
 const renderer=readFileSync('cloudflare-rh/src/mdnice-renderer.js','utf8');
 const ui=readFileSync('cloudflare-rh/public/toolbox/mdnice.js','utf8');
 const html=readFileSync('cloudflare-rh/public/toolbox/mdnice.html','utf8');
 assert.match(renderer,/data-rh-blocked-image/);
 assert.match(renderer,/data-rh-math-error/);
 assert.match(ui,/publicationReport\(publicationSnapshot\(\)\)/);
 assert.match(ui,/function invalidateBatch\(\)\{resetPublication/);
 for(const id of ['publicationPanel','publishVersion','publishCheck','publishPlain','publishManual','publishWarnings','manualCopyText'])assert.ok(html.includes('id="'+id+'"'));
});

test('publication and batch completion ignore outdated UI operations',()=>{
 const formula=readFileSync('cloudflare-rh/public/toolbox/mdnice-formula.js','utf8'),ui=readFileSync('cloudflare-rh/public/toolbox/mdnice.js','utf8');
 assert.match(formula,/removeAttribute\('data-rh-math-error'\)/);
 assert.match(formula,/onProgress\(i\+1,nodes\.length\);\s*\}\s*if\(!isCurrent\(\)\)/);
 assert.match(ui,/if\(epoch!==publishEpoch\)return/);
 assert.match(ui,/if\(n!==batchSeq\)return/);
 assert.match(ui,/\$\('batchCancel'\)\.onclick/);
});

test('async insertion rejects stale document, selection, epoch, composition and overflow',()=>{
 const source={value:'甲乙丙',selectionStart:1,selectionEnd:2,setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end)}};
 const snapshot=insertionSnapshot('doc',source,2);assert.ok(Object.isFrozen(snapshot));
 assert.throws(()=>commitInsertion(snapshot,'other',source,2,'X'));
 assert.throws(()=>commitInsertion(snapshot,'doc',source,3,'X'));
 assert.throws(()=>commitInsertion(snapshot,'doc',source,2,'X',true));
 source.selectionStart=0;assert.throws(()=>commitInsertion(snapshot,'doc',source,2,'X'));source.selectionStart=1;
 assert.throws(()=>commitInsertion(snapshot,'doc',source,2,'x'.repeat(50001)));
 assert.equal(source.value,'甲乙丙');commitInsertion(snapshot,'doc',source,2,'X');assert.equal(source.value,'甲X丙');
 assert.throws(()=>commitInsertion(snapshot,'doc',source,2,'Y'));
});

test('image publishing decodes and checks abort before any network upload',()=>{
 const ui=readFileSync('cloudflare-rh/public/toolbox/mdnice.js','utf8');
 const core=readFileSync('cloudflare-rh/public/toolbox/mdnice-core.js','utf8');
 assert.match(ui,/const bytes=await verifyPublicJpeg\(asset\.data,signal\)/);
 assert.match(ui,/signal\.throwIfAborted\(\);\s*if\(token!==/);
 assert.match(core,/await image\.decode\(\)/);
 assert.match(core,/btoa\(raw\)!==m\[2\]/);
 assert.match(core,/finally\{URL\.revokeObjectURL\(url\)\}/);
});
