import assert from 'node:assert/strict';
import {runnerOptions,compileOptions,progressText,syncArtifact,standardPage,previewGeometry,previewPage,resultWarnings,boundedLog,resultReport,failureSummary,reusableResult,passReport,resultQualityWarnings,packageEndpoint,permitsLocalCache,REMOTE_PACKAGE_PATH,probePackageService,missingResources,optionalBiblatexResourceProbes,missingFonts,elegantAuditSummary,nativeFontRuntimeFailure,publicationResourcePlan} from './busytex-contract.mjs';
const progress=()=>{},r=runnerOptions('extra',progress);
assert.equal(r.engineMode,'combined');assert.deepEqual(r.preloadDataPackages,['/texlyre/core/busytex/texlive-extra.js']);assert.equal(r.onDownloadProgress,progress);assert.deepEqual(r.catalogDataPackages,[]);
assert.throws(()=>runnerOptions('../bad',progress));
assert.deepEqual(runnerOptions('extra',progress,true).preloadDataPackages,['/texlyre/core/busytex/texlive-extra.js','/texlyre/core/busytex/texlive-rhmath-zh.js']);
for(const collection of ['basic','recommended'])assert.equal(runnerOptions(collection,progress,true).preloadDataPackages.length,1);
assert.throws(()=>runnerOptions('extra',progress,'true'));
const snapshot={main:'chapters/main.tex',input:'中文',additionalFiles:[{path:'chapters/proof.tex',content:Uint8Array.of(1)}],settings:{biber:true,bibtex:false,index:true}};
const c=compileOptions(snapshot);assert.equal(c.mainTexPath,snapshot.main);assert.equal(c.input,snapshot.input);assert.equal(c.biber,true);assert.equal(c.makeindex,true);assert.equal(c.shellEscape,false);assert.deepEqual(c.shellHandlerScripts,[]);assert.equal(c.remoteEndpoint,undefined);
assert.match(progressText({percent:25.8}),/25%/);assert.doesNotMatch(progressText({percent:Infinity}),/%/);
assert.equal(syncArtifact(null),null);assert.equal(syncArtifact(Uint8Array.of(31,139,0)).suffix,'.synctex.gz');assert.equal(syncArtifact(Uint8Array.of(83,121,110)).suffix,'.synctex');
assert.equal(standardPage({rotate:0,userUnit:1,view:[0,0,600,800]}),true);assert.equal(standardPage({rotate:0,userUnit:2,view:[0,0,600,800]}),false);assert.equal(standardPage({rotate:90,userUnit:1,view:[0,0,600,800]}),false);
console.log('BusyTeX 1.4.1 contract, progress, SyncTeX artifacts and page units passed.');

assert.equal(previewPage('2',3),2);for(const input of ['0','4','1.2','1e0','-1',''])assert.equal(previewPage(input,3),null);
const large=previewGeometry(10000,20000,900,2,2);assert.ok(large.scale*20000<=2400);assert.ok(large.scale**2*10000*20000<=4000000);
assert.throws(()=>previewGeometry(0,100,800,1));assert.throws(()=>previewGeometry(100,100,800,3));
assert.deepEqual(resultWarnings('Missing character: x\nLaTeX Warning: There were undefined references.\nOverfull \\hbox').map(x=>x.code),['missing-glyph','references','layout']);
assert.equal(resultWarnings('Output written on main.pdf').length,0);
console.log('Independent PDF preview geometry, page input and log warning tests passed.');

const clean='Output written on main.pdf (1 page).';
assert.equal(reusableResult({log:clean}),true);
assert.equal(reusableResult({log:clean+'\nOverfull \\hbox'}),true);
for(const log of ['! Undefined control sequence.','./章节/a.tex:2: LaTeX Error: test','Missing character: x','Font shape T1/foo/m/n undefined','Please run Biber','No file main.ind.','There were undefined citations.','Label(s) may have changed','']){
 assert.equal(reusableResult({log}),false,log);
}
assert.equal(reusableResult({log:clean,error:'engine error'}),false);
const long='! Undefined control sequence.\n'+'x\n'.repeat(2200000)+clean;
const report=resultReport({log:long,error:'actual error'});
assert.equal(report.truncated,true);
assert.ok(report.preview.includes('Undefined control sequence'));
assert.ok(report.preview.includes(clean));
assert.ok(report.download.includes('actual error'));
assert.ok(report.log.includes('中间日志已省略'));
assert.equal(reusableResult({log:long}),false);
assert.equal(boundedLog('x'.repeat(500),100).truncated,true);
assert.ok(!boundedLog('x'.repeat(500),100).text.includes('xxx'));
assert.ok(resultReport({error:'network failed'}).download.includes('network failed'));
console.log('Advanced bounded diagnostics and conservative PDF reuse passed.');

assert.equal(r.initRetries,0);
const passes=[{cmd:'xelatex main.tex',exit_code:0,missfontlog:'',aux:'PRIVATE-AUX-MARKER'},{cmd:'biber main',exit_code:2,missfontlog:''},{cmd:'xelatex main.tex',exit_code:0,missfontlog:'font diagnostic'}];
const pass=passReport(passes);
assert.ok(pass.text.includes('biber main | 退出码：2'));
assert.ok(pass.text.includes('font diagnostic'));
assert.ok(!pass.text.includes('PRIVATE-AUX-MARKER'));
assert.deepEqual(pass.warnings.map(x=>x.code),['pass-exit','pass-font']);
assert.equal(reusableResult({log:clean,logs:passes}),false);
assert.equal(reusableResult({log:clean,logs:[passes[0]]}),true);
assert.equal(resultQualityWarnings({log:clean,logs:[]}).length,0);
assert.ok(passReport(Array(65).fill(passes[0])).warnings.some(x=>x.code==='passes-truncated'));
assert.ok(passReport([null]).warnings.some(x=>x.code==='pass-invalid'));
assert.ok(passReport([{cmd:'unknown'}]).warnings.some(x=>x.code==='pass-exit'));
assert.equal(passReport(undefined).text,'');
console.log('Real BusyTeX pass records, font diagnostics and bounded summaries passed.');

assert.equal(REMOTE_PACKAGE_PATH,'/rhmath-texlive');
assert.equal(packageEndpoint(false,'https://example.org'),undefined);
assert.equal(packageEndpoint(undefined),undefined);
assert.equal(packageEndpoint(true,'https://example.org'),'https://example.org/rhmath-texlive');
assert.equal(packageEndpoint(true,'http://127.0.0.1:4173'),'http://127.0.0.1:4173/rhmath-texlive');
for(const origin of ['http://example.org','https://example.org/path','https://user:pass@example.org','https://example.org?token=x','file:///tmp/a','https://example.org/'])assert.throws(()=>packageEndpoint(true,origin));
assert.throws(()=>packageEndpoint('https://evil.example','https://example.org'));
const remote=compileOptions({...snapshot,settings:{...snapshot.settings,engine:'xe',remotePackages:true}},'https://example.org');
assert.equal(remote.remoteEndpoint,'https://example.org/rhmath-texlive/xe');
for(const engine of ['xe','pdf','lua'])assert.equal(compileOptions({...snapshot,settings:{...snapshot.settings,engine,remotePackages:true}},'https://example.org').remoteEndpoint,'https://example.org/rhmath-texlive/'+engine);
assert.throws(()=>compileOptions({...snapshot,settings:{...snapshot.settings,engine:'invalid',remotePackages:true}},'https://example.org'));
assert.equal(remote.shellEscape,false);
assert.deepEqual(remote.shellHandlerScripts,[]);
assert.equal(compileOptions({...snapshot,settings:{...snapshot.settings,remoteEndpoint:'https://evil.example'}},'https://example.org').remoteEndpoint,undefined);
assert.equal(permitsLocalCache({remotePackages:true}),false);
assert.equal(permitsLocalCache({remotePackages:false}),true);
assert.equal(permitsLocalCache({}),true);
console.log('Explicit same-origin package service, no arbitrary endpoint and cache isolation passed.');

const readyHeaders={'X-RHMath-TexLive':'2026','X-RHMath-Resource-Protocol':'1','X-RHMath-Engine-Routing':'1','Content-Type':'application/json'};
const resourceHeaders={'fileid':'article.cls','Content-Type':'application/octet-stream','Content-Length':'12'};
const signal={};
const response=(headers,status=200)=>({status,headers:{get:k=>headers[k]}});
const basePaths=['26/article.cls','26/amsmath.sty','26/biblatex.sty','26/makeidx.sty'];
const chinesePaths=['26/ctexbook.cls','26/ctexart.cls','26/fontspec.sty','26/xeCJK.sty','26/busytex-fontindex.txt',...['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'].map(name=>'47/'+name+'.otf')];
for(const engine of ['xe','pdf','lua']){
 const calls=[];
 assert.equal(await probePackageService('https://example.org',async(url,options)=>{
  calls.push(url);
  assert.equal(options.method,'HEAD');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.signal,signal);
  return response(calls.length===1?readyHeaders:{...resourceHeaders,fileid:url.split('/').at(-1),'Content-Length':'24'});
 },signal,engine),true);
 const prefix='https://example.org/rhmath-texlive/';
 const expected=[...basePaths,...(engine==='pdf'?[]:chinesePaths.map(path=>engine==='lua'&&path==='26/xeCJK.sty'?'26/luatexja.sty':path))];
 assert.deepEqual(publicationResourcePlan(engine).map(([format,name])=>format+'/'+name),expected);
 assert.deepEqual(calls,[prefix+'0/rhmath-health.json',...expected.map(path=>prefix+engine+'/'+path)]);
}
for(const path of [...basePaths,...chinesePaths]){
 const name=path.split('/').at(-1);
 await assert.rejects(()=>probePackageService('https://example.org',async(url)=>{
  if(url.endsWith('/0/rhmath-health.json'))return response(readyHeaders);
  return response({...resourceHeaders,fileid:url.split('/').at(-1),'Content-Length':'24'},url.endsWith('/'+path)?404:200);
 },signal,'xe'),new RegExp(name.replaceAll('.','\\.')));
}
await assert.rejects(()=>probePackageService('https://example.org',async(url)=>url.endsWith('/0/rhmath-health.json')?response(readyHeaders):response({...resourceHeaders,fileid:url.split('/').at(-1),'Content-Length':'24'},url.endsWith('/luatexja.sty')?404:200),signal,'lua'),/luatexja\.sty/);
for(const [name,length] of [['busytex-fontindex.txt','17'],['FandolSong-Regular.otf','11']]){
 await assert.rejects(()=>probePackageService('https://example.org',async(url)=>{
  if(url.endsWith('/0/rhmath-health.json'))return response(readyHeaders);
  return response({...resourceHeaders,fileid:url.split('/').at(-1),'Content-Length':url.endsWith('/'+name)?length:'24'});
 },signal,'lua'),new RegExp(name.replaceAll('.','\\.')));
}
for(const status of [404,503,302])await assert.rejects(()=>probePackageService('https://example.org',async()=>response(readyHeaders,status),signal,'xe'));
await assert.rejects(()=>probePackageService('https://example.org',async()=>response({}),signal,'xe'));
let oldCalls=0;
await assert.rejects(()=>probePackageService('https://example.org',async()=>{oldCalls++;return response({...readyHeaders,'X-RHMath-Engine-Routing':null})},signal,'xe'));
assert.equal(oldCalls,1);
for(const [headers,status] of [[resourceHeaders,404],[{...resourceHeaders,fileid:'wrong.cls'},200],[{...resourceHeaders,'Content-Type':'text/html'},200],[{...resourceHeaders,'Content-Length':'0'},200],[{...resourceHeaders,'Content-Length':'67108865'},200],[{...resourceHeaders,'Content-Length':null},200]]){
 let calls=0;await assert.rejects(()=>probePackageService('https://example.org',async()=>++calls===1?response(readyHeaders):response(headers,status),signal,'pdf'));
 assert.equal(calls,2);
}
await assert.rejects(()=>probePackageService('https://example.org',async()=>{throw Error('must not fetch')},signal,'bad'));


const auditHeader='ElegantBook=pinned-ready,ElegantNote=pinned,ElegantPaper=different';
assert.ok(elegantAuditSummary(auditHeader).includes('ElegantBook：所列原版类与字体条件通过'));
assert.ok(elegantAuditSummary(auditHeader).includes('ElegantNote：原版类已匹配，字体条件未齐'));
assert.ok(elegantAuditSummary(auditHeader).includes('ElegantPaper：类文件与固定原版不同'));
for(const value of [null,'','ElegantBook=missing','ElegantBook=missing,ElegantBook=missing,ElegantPaper=pinned','ElegantBook=missing,ElegantNote=ready,ElegantPaper=pinned','x'.repeat(201)])
 assert.equal(elegantAuditSummary(value),'Elegant 原版资源审计状态未知。');
let delivered=[];
assert.equal(await probePackageService('https://example.org',async(url)=>url.endsWith('/rhmath-health.json')?response({...readyHeaders,'X-RHMath-Elegant-Audit':auditHeader}):response({...resourceHeaders,fileid:url.split('/').at(-1)}),signal,'pdf',info=>delivered.push(info)),true);
assert.deepEqual(delivered,[elegantAuditSummary(auditHeader)]);
delivered=[];
await assert.rejects(()=>probePackageService('https://example.org',async(url)=>url.endsWith('/rhmath-health.json')?response({...readyHeaders,'X-RHMath-Elegant-Audit':auditHeader}):response(resourceHeaders,404),signal,'pdf',info=>delivered.push(info)));
assert.equal(delivered.length,0);

const missingLog="! LaTeX Error: File \x60rhmath-absent-test.sty' not found.\nType X to quit or <RETURN> to proceed,";
assert.deepEqual(missingResources(missingLog),['rhmath-absent-test.sty']);
assert.deepEqual(missingResources(missingLog+'\n'+missingLog),['rhmath-absent-test.sty']);
assert.deepEqual(missingResources("! LaTeX Error: File \x60章节/图.png' not found."),['章节/图.png']);
assert.deepEqual(missingResources("Font fake cannot be found."),[]);
assert.deepEqual(missingResources("File \x60abc\u0001.sty' not found."),[]);
assert.equal(missingResources(Array.from({length:40},(_,i)=>"File \x60x"+i+".sty' not found.").join('\n')).length,32);
assert.ok(resultQualityWarnings({log:clean,logs:[{cmd:'xelatex',exit_code:1,log:missingLog}]}).some(x=>x.code==='missing-resource'&&x.message.includes('rhmath-absent-test.sty')));
assert.equal(reusableResult({log:clean,logs:[{cmd:'xelatex',exit_code:0,log:missingLog}]}),false);
console.log('Actual missing file log signatures and structured error diagnostics passed.');

assert.deepEqual(missingResources("! I can't find file \x60chapters/proof.tex'.\nI couldn't open database file references.bib\nI couldn't open style file plain.bst"),["chapters/proof.tex","references.bib","plain.bst"]);
assert.deepEqual(missingResources('ERROR - Cannot find "refs.bib"!'),['refs.bib']);
assert.deepEqual(missingResources('No file main.aux.\nNo file main.toc.\nNo file main.bbl.'),[]);
assert.deepEqual(missingFonts('Package fontspec Error: The font "FandolSong-Regular"\n(fontspec) cannot be found.'),['FandolSong-Regular']);
assert.deepEqual(missingFonts('Font "Example Math" not loadable'),['Example Math']);
assert.deepEqual(missingFonts('Font shape T1/foo/m/n undefined'),[]);
assert.equal(reusableResult({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:0,log:'Missing character: x'}]}),false);
assert.equal(reusableResult({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:0,log:'There were undefined references.'},{cmd:'xelatex main.tex',exit_code:0,log:clean}]}),true);
assert.equal(reusableResult({log:clean,logs:[{cmd:'lualatex main.tex',exit_code:0,log:'There were undefined citations.'}]}),false);
assert.ok(resultQualityWarnings({log:clean,error:'I couldn\'t open database file refs.bib'}).some(x=>x.code==='missing-resource'&&x.message.includes('文献数据库')));
assert.ok(resultQualityWarnings({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:1,log:'! Undefined control sequence.'}]}).some(x=>x.code==='tex-error'));
assert.ok(resultQualityWarnings({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:1,log:'The font "FandolSong-Regular" cannot be found.'}]}).some(x=>x.code==='missing-font'&&x.message.includes('FandolSong-Regular')));
assert.ok(resultQualityWarnings({log:"File \x60chapters/图.png' not found."}).some(x=>x.message.includes('图片附件')));
assert.equal(resultQualityWarnings({log:clean,logs:[{cmd:'xelatex',exit_code:0,log:'Overfull \\hbox'}]}).filter(x=>x.code==='layout').length,1);

const earlyFaults=['Missing character: 中文','! Undefined control sequence.','Font shape T1/foo/m/n undefined','[RHMath：中间日志已省略]'];
for(const log of earlyFaults){
 const result={log:clean,logs:[{cmd:'xelatex main.tex',exit_code:0,log},{cmd:'xelatex main.tex',exit_code:0,log:clean}]};
 assert.equal(reusableResult(result),false,log);
}
for(const log of ['There were undefined references.','Please rerun LaTeX','No file main.bbl.','']){
 assert.equal(reusableResult({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:0,log},{cmd:'xelatex main.tex',exit_code:0,log:clean}]}),true,log);
}

// BusyTeX 1.4.1 clears earlier .log files but keeps their stdout/stderr in the transcript.
const wasmPass=(cmd,channels={})=>({cmd,exit_code:0,texmflog:'',missfontlog:'',log:'',stdout:'',stderr:'',...channels});
const transcript=logs=>({success:true,logs,log:logs.map(p=>[`$ ${p.cmd}`,`EXITCODE: ${p.exit_code}`,'','TEXMFLOG:',p.texmflog,
 '==','MISSFONTLOG:',p.missfontlog,'==','LOG:',p.log,'==','STDOUT:',p.stdout,'==','STDERR:',p.stderr,'======'].join('\n')).join('\n\n')});
const earlyLua=wasmPass('luahblatex main.tex',{stdout:'No file main.ind.\nLaTeX Warning: There were undefined citations.'});
const indexPass=wasmPass('makeindex main.idx',{stderr:'Generating output file main.ind....done.'});
const finalLua=wasmPass('luahblatex main.tex',{log:clean});
const completeLua=transcript([earlyLua,indexPass,finalLua]);
assert.equal(reusableResult(completeLua),true);
assert.equal(reusableResult({...completeLua,log:completeLua.log+'\nAdditional evidence'}),false);
assert.equal(reusableResult({...completeLua,logs:[]}),false);
assert.equal(reusableResult(transcript([earlyLua,indexPass,{...finalLua,log:''}])),false);
assert.equal(reusableResult(transcript([earlyLua,indexPass,{...finalLua,stdout:'No file main.ind.'}])),false);
assert.equal(reusableResult(transcript([{...earlyLua,stderr:'Missing character: x'},indexPass,finalLua])),false);
assert.equal(reusableResult(transcript([earlyLua,wasmPass('biber main',{stderr:"WARN - I didn't find a database entry for 'lost'"}),finalLua])),false);
assert.equal(reusableResult(transcript([earlyLua,{...indexPass,exit_code:1},finalLua])),false);
console.log('Verified BusyTeX transcripts resolve only superseded early TeX notices.');

assert.deepEqual(missingFonts('The font "FandolSong-Regular"\r(fontspec) cannot be found.'),['FandolSong-Regular']);
const crLog='! Undefined control sequence.\r'+'x\r'.repeat(400)+'Output written on main.pdf';
const crReport=boundedLog(crLog,150);
assert.equal(crReport.truncated,true);
assert.ok(crReport.text.length<=150);
assert.ok(crReport.text.includes('Undefined control sequence'));
assert.ok(crReport.text.includes('Output written on main.pdf'));
assert.equal(resultWarnings('first\r[RHMath：中间日志已省略]\rlast').some(x=>x.code==='truncated'),true);
for(const limit of [0,1,10,40,100,150])assert.ok(boundedLog('x\r\n'.repeat(200),limit).text.length<=limit);
assert.equal(boundedLog('a\r\nb',100).text,'a\r\nb');

const xdvi='xdvipdfmx:fatal: Could not open specified DVI (or XDV) file: main.xdv';
const early='! LaTeX Error: File \x60ctexbook.cls\' not found.';
const faultReport=failureSummary({log:xdvi,logs:[{cmd:'xelatex main.tex',exit_code:1,log:'kdebug: search\n'+early+'\n'+ 'kdebug: noise\n'.repeat(30000)},{cmd:'xdvipdfmx main.xdv',exit_code:1,log:xdvi}]});
assert.ok(faultReport.includes('第 1 轮：xelatex main.tex'));
assert.ok(faultReport.includes(early));
assert.ok(faultReport.includes(xdvi));
assert.equal(faultReport.split(xdvi).length,2);
assert.ok(!faultReport.includes('kdebug:'));
assert.equal(failureSummary({log:clean}), '');
assert.ok(failureSummary({log:'ERROR - Cannot find "refs.bib"!'}).includes('refs.bib'));
assert.ok(failureSummary({log:Array.from({length:100},(_,i)=>'! '+i+' '+ 'a'.repeat(2000)).join('\n')}).length<8000);


const ctexFailure=resultQualityWarnings({log:"! LaTeX Error: File \x60ctexbook.cls' not found."});
assert.ok(ctexFailure.some(w=>w.code==='missing-resource'&&w.message.includes('原生 TeX Live 2026')&&w.message.includes('仅切换 Extra')));
assert.ok(resultQualityWarnings({log:"! LaTeX Error: File \x60other.sty' not found."}).some(w=>w.code==='missing-resource'&&!w.message.includes('中文语言集合')));
console.log('CTeX missing-resource advice passed.');

// Shared bibliography quality rules: backend faults remain blockers even after final TeX.
for(const [log,code] of [
 ["Repeated entry---line 1 of file refs.bib","bib-duplicate"],
 ["Warning--empty year in foo","bib-warning"],
 ["[12] Biber.pm:42> ERROR - Cannot find refs.bib","bib-error"],
 ["x".repeat(12001),"bib-incomplete"]
]){
 assert.equal(reusableResult({log}),false);
 assert.ok(resultQualityWarnings({log:clean,logs:[{cmd:'biber main',exit_code:0,log},{cmd:'xelatex main.tex',exit_code:0,log:clean}]}).some(w=>w.code===code));
}
assert.equal(reusableResult({log:clean,logs:[{cmd:'bibtex main',exit_code:0,log:"Warning--I didn't find a database entry for \"missing\""},{cmd:'xelatex main.tex',exit_code:0,log:clean}]}),false);
assert.equal(reusableResult({log:clean,logs:[{cmd:'xelatex main.tex',exit_code:0,log:"LaTeX Warning: Citation 'missing' undefined"},{cmd:'xelatex main.tex',exit_code:0,log:clean}]}),true);

// Native runtime errors are hard faults, distinct from missing font resources.
for(const fault of ['internal error; cannot read font names','XeTeX (FontMgr) internal error, cannot read font names (ucnv_open failed)','XeTeX (FontMgr) fontconfig initialization failed!','XeTeX (FontMgr) FreeType initialization failed!']){
 assert.equal(nativeFontRuntimeFailure(fault),true);
 assert.equal(resultWarnings(fault).filter(w=>w.code==='native-font-runtime').length,1);
 for(const field of ['log','stdout','stderr','missfontlog']){
  const result={success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,[field]:fault}]};
  assert.equal(reusableResult(result),false,field);
  assert.equal(resultQualityWarnings(result).filter(w=>w.code==='native-font-runtime').length,1);
  assert.ok(failureSummary(result).includes(fault));
 }
 assert.equal(reusableResult({success:true,log:clean,error:fault}),false);
 assert.ok(failureSummary({log:clean,error:fault}).includes(fault));
}
assert.equal(nativeFontRuntimeFailure('Font FandolSong-Regular cannot be found'),false);
console.log('Shared native font runtime failure and cache rejection contracts passed.');

// Incomplete aggregate transcripts must not hide hard evidence in other returned channels.
for(const field of ['stdout','stderr','missfontlog']){
 for(const [fault,code] of [
  ['Missing character: x','missing-glyph'],
  ["! LaTeX Error: File \`ctexbook.cls' not found.",'missing-resource'],
  ['! Undefined control sequence.','tex-error'],
  ['The font "FandolSong-Regular" cannot be found.','missing-font'],
  ['ERROR - Cannot find refs.bib','bib-error']
 ]){
  const result={success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,[field]:fault}]};
  assert.ok(resultQualityWarnings(result).some(w=>w.code===code),field+': '+code);
  assert.equal(reusableResult(result),false);
 }
}
const hiddenError={success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,stderr:"! LaTeX Error: File \`ctexbook.cls' not found."}]};
assert.ok(failureSummary(hiddenError).includes('ctexbook.cls'));
assert.equal(reusableResult({success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,texmflog:'lookup: ctexbook.cls not found'}]}),true);
assert.equal(reusableResult({success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,stdout:'There were undefined references.'}]}),false);
assert.equal(reusableResult({success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,stdout:'There were undefined references.'},{cmd:'xelatex',exit_code:0,log:clean}]}),true);
console.log('Incomplete transcript channel diagnostics, final references and lookup trace exclusion passed.');

for(const fault of ['not enough memo\nry for buffer allocation','not enough mem\nory for buffer allocation','cannot allocate memory','allocation failed','fatal: memory exhausted (realloc of 1190896 bytes).','Cannot enlarge memory, requested 604975104 bytes, but the limit is 603979776 bytes!']){
 assert.ok(resultWarnings(fault).some(w=>w.code==='runtime-capacity'));
 for(const field of ['log','stdout','stderr','missfontlog']){
  const result={success:true,log:clean,logs:[{cmd:'xelatex',exit_code:0,log:clean,[field]:fault}]};
  assert.ok(resultQualityWarnings(result).some(w=>w.code==='runtime-capacity'));
  assert.equal(reusableResult(result),false);
 }
}

// Optional data-model probes are informational only when the exact package
// and severity are present. Never exempt these filenames from real errors.
{
 const info=["Package biblatex Info: ... file 'numeric.dbx' not found.","Package biblatex Info: ... file 'biblatex-dm.cfg' not found."];
 const log=clean+'\n'+info.join('\r\n');
 assert.deepEqual(optionalBiblatexResourceProbes(log),['numeric.dbx','biblatex-dm.cfg']);
 assert.deepEqual(missingResources(log),[]);
 assert.equal(reusableResult({log}),true);
 for(const name of ['numeric.dbx','biblatex-dm.cfg']){
  for(const severity of ['! LaTeX Error:','Package biblatex Warning:','Package biblatex Error:','']){
   const bad=severity+" File '"+name+"' not found.";
   assert.deepEqual(missingResources(log+'\n'+bad),[name]);
   assert.equal(reusableResult({log:log+'\n'+bad}),false);
  }
 }
 for(const message of ["Package biblatex Info: ... file 'custom.dbx' not found.","Package other Info: ... file 'numeric.dbx' not found.","Package biblatex Info: ... file 'numeric.dbx' not found. Additional error"]){
  assert.equal(optionalBiblatexResourceProbes(message).length,0);
  assert.equal(missingResources(message).length,1);
 }
 assert.equal(reusableResult({log:log+'\nLaTeX Warning: There were undefined references.'}),false);
 assert.equal(reusableResult({log,logs:[{cmd:'xelatex',exit_code:0,log:"! LaTeX Error: File 'numeric.dbx' not found."}]}),false);
}

// Real wrapped fontloader failure remains visible in the compact summary.
// The original line break is kept; unrelated lines/channels cannot be joined.
for(const fault of ['not enough memo\nry for buffer allocation','not enough mem\nory for buffer allocation','cannot allocate memory','fatal: memory exhausted (realloc of 1190896 bytes).','Cannot enlarge memory, requested 604975104 bytes, but the limit is 603979776 bytes!']){
 const line='fontloader-basics-gen.lua:363: '+fault;
 for(const result of [{log:line},{error:line},{engineTrace:line},{logs:[{cmd:'luahblatex',stderr:line}]}]){
  assert.ok(failureSummary(result).includes(line));
  assert.ok(resultQualityWarnings(result).some(w=>w.code==='runtime-capacity'));
 }
 assert.equal(reusableResult({success:true,log:clean,engineTrace:line}),false);
}
assert.equal(failureSummary({log:'not enough memo\n\nry for buffer allocation'}),'');
assert.equal(failureSummary({log:'not enough memo',error:'ry for buffer allocation'}),'');
assert.equal(failureSummary({log:clean,logs:[{texmflog:'not enough memory for buffer allocation'}]}),'');
assert.equal(reusableResult({success:true,log:clean,engineTrace:'internal error; cannot read font names'}),false);

const {runtimeCapacityDetails,runtimeCapacityEvidence}=await import('./busytex-contract.mjs');
const reportedMemory='Cannot enlarge memory, requested 604975104 bytes, but the limit is 603979776 bytes!';
assert.deepEqual(runtimeCapacityDetails(reportedMemory),{requestedBytes:604975104,limitBytes:603979776});
assert.equal(runtimeCapacityDetails('Cannot enlarge memory, requested 604975104 bytes,','but the limit is 603979776 bytes!'),null);
assert.equal(runtimeCapacityDetails('Cannot enlarge memory, requested 1 bytes, but the limit is 2 bytes!'),null);
assert.equal(runtimeCapacityDetails('Cannot enlarge memory, requested 9999999999999999 bytes, but the limit is 1 bytes!'),null);
assert.ok(runtimeCapacityEvidence(reportedMemory).includes('603979776 字节'));
assert.ok(resultWarnings(reportedMemory).find(x=>x.code==='runtime-capacity').message.includes('604975104 字节'));
