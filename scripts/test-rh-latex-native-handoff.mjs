import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {zipSync} from 'fflate';
import {nativeTdsFile,nativeBuildConfig,nativeDependencySummary,nativeGraphicRow,nativeProjectCheck,nativeFingerprint,validateNativeResult,readNativeResult,nativeLocalOrigin,probeNativeLocal,compileNativeLocal,cancelNativeLocal,nativeLocalStatus,nativeCacheIdentity,nativeCacheScope,createNativeCache} from '../cloudflare-rh/src/latex-native-handoff.js';
const enc=new TextEncoder(),hash=async bytes=>createHash('sha256').update(bytes).digest('hex');
const main=['main.tex',enc.encode('abc')],entries=[main,['章节.tex',enc.encode('x')]];
assert.equal(await nativeFingerprint([main],hash),await hash(enc.encode('RHMath-native-project-v1\n6d61696e2e746578:3:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\n')));
assert.equal(await nativeFingerprint(entries,hash),await nativeFingerprint([...entries].reverse(),hash));
assert.notEqual(await nativeFingerprint(entries,hash),await nativeFingerprint([main,['章节.tex',enc.encode('y')]],hash));
nativeProjectCheck(entries,'main.tex','xelatex');
for(const ext of ['lof','lot','out','idx','ind','ilg','blg','glo','gls','glg','acn','acr','alg']){
 for(const name of ['main.'+ext,'chapters/part.'+ext.toUpperCase()]){
  assert.throws(()=>nativeProjectCheck([...entries,[name,enc.encode('old')]],'main.tex','xelatex'),/陈旧/);
 }
}
assert.throws(()=>nativeProjectCheck([...entries,['MAIN.PDF',enc.encode('old')]],'main.tex','xelatex'),/陈旧/);
nativeProjectCheck([...entries,...['main.bbl','custom.ist','custom.xdy','figures/example.pdf'].map(name=>[name,enc.encode('source')])],'main.tex','xelatex');

for(const name of ['../x.tex','main.aux','main.pdf','MAIN.TEX','a:b'])assert.throws(()=>nativeProjectCheck([...entries,[name,enc.encode('x')]],'main.tex','xelatex'));
for(const paths of [['chapters/a.tex','Chapters/b.tex'],['chapter','Chapter/part.tex'],['chapter/part.tex','CHAPTER'],['chapter','chapter/part.tex']]){
 assert.throws(()=>nativeProjectCheck([...entries,...paths.map(name=>[name,enc.encode('x')])],'main.tex','xelatex'),/冲突/);
}
nativeProjectCheck([...entries,['chapters/a.tex',enc.encode('x')],['chapters/b.tex',enc.encode('y')]],'main.tex','xelatex');
const expected={main:'main.tex',engine:'xelatex',projectSha256:await nativeFingerprint(entries,hash)};
const versions=Object.fromEntries(['pdflatex','xelatex','lualatex'].map(x=>[x,'TeX Live 2026']));
const pdf=enc.encode('%PDF-1.7\n'+' '.repeat(100)+'\n%%EOF\n');
const meta={...expected,schema:2,status:'compiled',exitCode:0,pdfBytes:pdf.length,versions};
const result=(r=meta,p=pdf)=>[['result.json',enc.encode(JSON.stringify(r))],['main.log',enc.encode('Output written on main.pdf')],...(p?[['main.pdf',p]]:[])];
assert.deepEqual(validateNativeResult(result(),expected).pdf,pdf);

const {privateReadySyncQuery,probePrivateNative:probeReadyNative}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const readyHealth={protocol:1,mode:'private-operator',release:'2026',readySyncQuery:1};
const readyHealthFetch=health=>async()=>new Response(JSON.stringify(health),{headers:{'Content-Type':'application/json'}});
assert.equal(await probeReadyNative('https://latex.example.test',readyHealthFetch(readyHealth),undefined,true),true);
assert.equal(await probeReadyNative('https://latex.example.test',readyHealthFetch({...readyHealth,readySyncQuery:undefined}),undefined,true),false);
assert.equal(await probeReadyNative('https://latex.example.test',readyHealthFetch({...readyHealth,readySyncQuery:undefined})),true);
assert.equal(await probeReadyNative('https://latex.example.test',readyHealthFetch({...readyHealth,release:'2025'}),undefined,true),false);
const readyExpected={...expected,pdfSha256:await hash(pdf),paths:['main.tex','chapter/one.tex']};
const readyOrigin='https://latex.example.test',readyToken='t'.repeat(48),readyJob='a'.repeat(32);
const readyForward={direction:'forward',source:'chapter/one.tex',line:3};
const readyReverse={direction:'reverse',page:1,x:42,y:51};
const readyReport={schema:1,scope:'native-synctex-cli-query',main:expected.main,engine:expected.engine,projectSha256:expected.projectSha256,pdfSha256:readyExpected.pdfSha256,direction:'forward',pages:2,hits:[{page:1,x:42,y:51}]};
const readyFetch=report=>async(url,options)=>{
 assert.equal(url,readyOrigin+'/rhmath-private-native/sync-query');
 assert.equal(options.headers.Authorization,'Bearer '+readyToken);
 assert.equal(options.headers['X-RHMath-Job'],readyJob);
 assert.equal(options.credentials,'omit');
 assert.equal(options.redirect,'error');
 const req=JSON.parse(options.body);
 assert.equal(req.projectSha256,expected.projectSha256);
 assert.equal(req.direction,report.direction);
 const text=JSON.stringify(report);
 return new Response(text,{headers:{'Content-Type':'application/json','Content-Length':String(enc.encode(text).length)}});
};
const readyRequest=(report,query=readyForward)=>privateReadySyncQuery(readyOrigin,readyFetch(report),readyToken,readyJob,readyExpected,query);
assert.deepEqual(await readyRequest(readyReport),{direction:'forward',pages:2,hits:readyReport.hits});
assert.deepEqual(await readyRequest({...readyReport,direction:'reverse',hits:[{source:'chapter/one.tex',line:3}]},readyReverse),{direction:'reverse',pages:2,hits:[{source:'chapter/one.tex',line:3}]});
for(const delta of [{pdfSha256:'f'.repeat(64)},{projectSha256:'f'.repeat(64)},{pages:0},{hits:[{page:3,x:42,y:51}]},{hits:[{page:1,x:-1,y:51}]},{hits:Array.from({length:257},()=>({page:1,x:42,y:51}))}]){
 await assert.rejects(()=>readyRequest({...readyReport,...delta}),/原生定位/);
}
await assert.rejects(()=>readyRequest({...readyReport,direction:'reverse',hits:[{source:'../secret',line:1}]},readyReverse),/原生定位/);
await assert.rejects(()=>readyRequest(readyReport,{direction:'forward',source:'other.tex',line:1}),/原生定位/);
await assert.rejects(()=>readyRequest(readyReport,{direction:'reverse',page:1,x:NaN,y:1}),/原生定位/);
await assert.rejects(()=>privateReadySyncQuery(readyOrigin,async()=>new Response(null,{status:404}),readyToken,readyJob,readyExpected,readyForward),/HTTP 404/);
await assert.rejects(()=>privateReadySyncQuery(readyOrigin,async()=>new Response('{}',{headers:{'Content-Type':'application/json','Content-Length':'65537'}}),readyToken,readyJob,readyExpected,readyForward),/容量/);
const automatic={schema:1,scope:'automatic-pdf-preflight',pdfSha256:await hash(pdf),status:'checked',pages:6,fontRecords:9,embeddedFonts:9,fontsWithoutExplicitUnicodeMap:3,embeddingPassed:true};
const automaticEntries=(report,p=pdf)=>result({...meta,publicationPreflight:report},p);
assert.deepEqual(validateNativeResult(automaticEntries(automatic),expected).publicationPreflight,automatic);
assert.equal(validateNativeResult(result(),expected).publicationPreflight,null);
const unavailableAutomatic={schema:1,scope:automatic.scope,pdfSha256:automatic.pdfSha256,status:'unavailable',reason:'timeout'};
assert.deepEqual((await readNativeResult(zipSync(Object.fromEntries(automaticEntries(unavailableAutomatic)),{level:0}),expected)).publicationPreflight,unavailableAutomatic);
assert.deepEqual((await readNativeResult(zipSync(Object.fromEntries(automaticEntries(automatic)),{level:0}),expected)).publicationPreflight,automatic);
for(const update of [{pages:0},{pages:10001},{fontRecords:4097},{embeddedFonts:10},{fontsWithoutExplicitUnicodeMap:10},{embeddingPassed:false},{schema:2},{scope:'other'},{pdfSha256:'f'.repeat(64)+'\n'},{extra:1}]){
 assert.throws(()=>validateNativeResult(automaticEntries({...automatic,...update}),expected),/自动 PDF 预检/);
}
assert.throws(()=>validateNativeResult(automaticEntries({...unavailableAutomatic,reason:'unknown'}),expected),/自动 PDF 预检/);
assert.throws(()=>validateNativeResult(result({...meta,status:'failed',exitCode:2,pdfBytes:0,publicationPreflight:automatic},null),expected),/自动 PDF 预检/);
await assert.rejects(()=>readNativeResult(zipSync(Object.fromEntries(automaticEntries({...automatic,pdfSha256:'f'.repeat(64)})),{level:0}),expected),/SHA-256/);
const automaticUnembedded={...automatic,embeddedFonts:8,embeddingPassed:false};
assert.deepEqual(validateNativeResult(automaticEntries(automaticUnembedded),expected).publicationPreflight,automaticUnembedded);

assert.equal((await readNativeResult(zipSync(Object.fromEntries(result()),{level:0}),expected)).status,'compiled');
for(const update of [{schema:1},{projectSha256:'0'.repeat(64)},{engine:'pdflatex'},{main:'a.tex'},{pdfBytes:1},{versions:{}},{exitCode:1},{status:'failed'}])assert.throws(()=>validateNativeResult(result({...meta,...update}),expected));
assert.throws(()=>validateNativeResult(result(meta,enc.encode('not a pdf')),expected));
assert.throws(()=>validateNativeResult([...result(),['unknown',enc.encode('x')]],expected));
assert.equal(validateNativeResult(result({...meta,status:'failed',exitCode:1,pdfBytes:0},null),expected).pdf,null);
assert.equal(validateNativeResult(result({...meta,status:'review'}),expected).status,'review');
console.log('Native handoff: cross-language fingerprint, stale/invalid results, ZIP and failure state passed.');

const {nativeManifestConfig}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const explicitBuild=nativeManifestConfig(enc.encode(JSON.stringify({schema:1,index:'xindy-english',glossaries:true})),['main.tex'],'main.tex','xelatex');
assert.deepEqual(explicitBuild,{index:'xindy-english',graphics:[],glossaries:true,minted:false,tlpdbSha256:undefined});
const defaultBuild=nativeManifestConfig(undefined,['main.tex'],'main.tex','xelatex');
assert.equal(defaultBuild.index,'makeindex');assert.equal(defaultBuild.glossaries,false);
for(const spec of [{schema:2},{schema:1,index:null},{schema:1,glossaries:'true'},{schema:1,graphics:null},{schema:1,unknown:true}]){
 assert.throws(()=>nativeManifestConfig(enc.encode(JSON.stringify(spec)),['main.tex'],'main.tex','xelatex'));
}
const buildExpected={...expected,...explicitBuild};
const buildMeta={...meta,graphicsPrebuild:[],indexMode:'xindy-english',xindyVerified:true,glossariesEnabled:true,glossariesVerified:true,glossaryRuns:1};
assert.equal(validateNativeResult(result(buildMeta),buildExpected).xindyVerified,true);
assert.equal(validateNativeResult(result(buildMeta),buildExpected).glossariesVerified,true);
for(const changes of [{indexMode:'makeindex'},{indexMode:'xindy-german-duden'},{xindyVerified:false},{glossariesEnabled:false},{glossariesVerified:false},{glossaryRuns:0},{glossaryRuns:4},{glossaryRuns:1.5}]){
 assert.throws(()=>validateNativeResult(result({...buildMeta,...changes}),buildExpected),/索引|术语表/);
}
assert.throws(()=>validateNativeResult(result({...meta,graphicsPrebuild:[]}),buildExpected),/索引/);
assert.equal(validateNativeResult(result({...buildMeta,status:'review',xindyVerified:false,glossariesVerified:false}),buildExpected).status,'review');
assert.equal(validateNativeResult(result({...buildMeta,status:'failed',exitCode:2,pdfBytes:0,xindyVerified:false,glossariesVerified:false,glossaryRuns:0},null),buildExpected).status,'failed');
const defaultMeta={...meta,graphicsPrebuild:[],indexMode:'makeindex',xindyVerified:false,glossariesEnabled:false,glossariesVerified:false,glossaryRuns:0};
assert.equal(validateNativeResult(result(defaultMeta),{...expected,...defaultBuild}).status,'compiled');
assert.throws(()=>validateNativeResult(result({...defaultMeta,glossaryRuns:1}),{...expected,...defaultBuild}),/术语表/);
assert.throws(()=>validateNativeResult(result({...defaultMeta,xindyVerified:true}),{...expected,...defaultBuild}),/索引/);



const graphicExpected={...expected,main:'book/main.tex',graphics:['curve.mp','diagram.svg','figure.asy','plot.eps']};
const graphicRows=[{tool:'metapost',output:'book/curve-1.mps'},{tool:'svg-pdf',output:'book/diagram.pdf'},{tool:'asymptote',output:'book/figure.pdf'},{tool:'eps-pdf',output:'book/plot.pdf'}];
const graphicMeta={...meta,main:graphicExpected.main,graphicsPrebuild:graphicRows};
assert.deepEqual(validateNativeResult(result(graphicMeta),graphicExpected).graphicsPrebuild,graphicRows);
assert.throws(()=>validateNativeResult(result({...graphicMeta,graphicsPrebuild:undefined}),graphicExpected),/绘图/);
assert.throws(()=>validateNativeResult(result({...graphicMeta,graphicsPrebuild:graphicRows.slice(0,2)}),graphicExpected),/绘图/);
assert.throws(()=>validateNativeResult(result({...graphicMeta,status:'review',graphicsPrebuild:graphicRows.slice(0,2)}),graphicExpected),/绘图/);
for(const rows of [[...graphicRows].reverse(),[{...graphicRows[0],output:'book/../curve-1.mps'},...graphicRows.slice(1)],[{...graphicRows[0],tool:'svg-pdf'},...graphicRows.slice(1)],[{...graphicRows[0],output:'curve-1.mps'},...graphicRows.slice(1)],[{...graphicRows[0],extra:true},...graphicRows.slice(1)],[...graphicRows,graphicRows[0]]]){
 assert.throws(()=>validateNativeResult(result({...graphicMeta,graphicsPrebuild:rows}),graphicExpected),/绘图/);
}
const graphicFailure={...graphicMeta,status:'failed',exitCode:2,pdfBytes:0,graphicsPrebuild:graphicRows.slice(0,2)};
assert.deepEqual(validateNativeResult(result(graphicFailure,null),graphicExpected).graphicsPrebuild,graphicRows.slice(0,2));
assert.throws(()=>validateNativeResult(result({...graphicFailure,graphicsPrebuild:graphicRows.slice(1)},null),graphicExpected),/绘图/);
assert.throws(()=>validateNativeResult(result(graphicMeta),{...graphicExpected,graphics:[]}),/绘图/);
const {graphics:ignoredGraphics,...legacyGraphicExpected}=graphicExpected;
assert.deepEqual(validateNativeResult(result(graphicMeta),legacyGraphicExpected).graphicsPrebuild,graphicRows);
assert.equal(validateNativeResult(result({...graphicMeta,graphicsPrebuild:undefined}),legacyGraphicExpected).graphicsPrebuild,null);
const graphicSpec=enc.encode(JSON.stringify({schema:1,graphics:[{tool:'svg-pdf',source:'diagram.svg'}]}));
assert.deepEqual(nativeManifestConfig(graphicSpec,['book/main.tex','book/diagram.svg'],'book/main.tex','xelatex').graphics,['diagram.svg']);

const origin='http://127.0.0.1:4174',token='x'.repeat(43),signal=new AbortController().signal,jobId='a'.repeat(32);
assert.equal(nativeLocalOrigin(origin),origin);
for(const x of ['https://rhmath.pages.dev','http://localhost:4174','http://127.0.0.1:99999','http://127.0.0.1:4174/','http://127.0.0.1.evil:4174'])assert.equal(nativeLocalOrigin(x),null);
let requests=0;
assert.equal(await probeNativeLocal('https://rhmath.pages.dev',()=>{requests++;throw Error('must not fetch')},signal),false);
assert.equal(requests,0);
assert.equal(await probeNativeLocal(origin,async()=>new Response(JSON.stringify({protocol:1,mode:'trusted-local',release:'2026',cancel:true,liveLog:true}),{headers:{'Content-Type':'application/json'}}),signal),true);
const zipped=zipSync(Object.fromEntries(result()),{level:0});
assert.deepEqual(await compileNativeLocal(origin,async(url,opts)=>{
 assert.equal(url,origin+'/rhmath-native/compile');assert.equal(opts.headers.Authorization,'Bearer '+token);
 assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.equal(opts.method,'POST');
 return new Response(zipped,{headers:{'Content-Type':'application/zip','Content-Length':String(zipped.length)}});
},token,zipped,expected,signal,jobId),zipped);
await assert.rejects(()=>compileNativeLocal('https://rhmath.pages.dev',()=>{throw Error('must not fetch')},token,zipped,expected,signal,jobId),/本机/);
await assert.rejects(()=>compileNativeLocal(origin,async()=>new Response(zipped,{headers:{'Content-Type':'application/zip','Content-Length':String(zipped.length-1)}}),token,zipped,expected,signal,jobId),/长度/);
await assert.rejects(()=>compileNativeLocal(origin,async()=>new Response(zipped,{status:409}),token,zipped,expected,signal,jobId),/已有任务/);

assert.equal(await cancelNativeLocal(origin,async(url,opts)=>{
 assert.equal(url,origin+'/rhmath-native/cancel');assert.equal(opts.headers['X-RHMath-Job'],jobId);
 return new Response(null,{status:202});
},token,jobId,signal),true);
assert.equal(await cancelNativeLocal(origin,async()=>new Response(null,{status:404}),token,jobId,signal),false);
await assert.rejects(()=>compileNativeLocal(origin,async()=>new Response(null,{status:410}),token,zipped,expected,signal,jobId),e=>e.nativeCancelled===true);

const live={phase:'running',receivedBytes:10,truncated:false,log:'TeX output'};
const liveJSON=JSON.stringify(live);
assert.deepEqual(await nativeLocalStatus(origin,async(url,opts)=>{
 assert.equal(url,origin+'/rhmath-native/status');assert.equal(opts.headers['X-RHMath-Job'],jobId);
 return new Response(liveJSON,{headers:{'Content-Type':'application/json','Content-Length':String(enc.encode(liveJSON).length)}});
},token,jobId,signal),live);
assert.equal(await nativeLocalStatus(origin,async()=>new Response(null,{status:404}),token,jobId,signal),null);
await assert.rejects(()=>nativeLocalStatus(origin,async()=>new Response(liveJSON,{headers:{'Content-Type':'application/json','Content-Length':'999999'}}),token,jobId,signal),/超限/);

const classicExpected={...expected,engine:'latex-dvips'};
nativeProjectCheck(entries,'main.tex','latex-dvips');
for(const name of ['main.dvi','MAIN.PS'])assert.throws(()=>nativeProjectCheck([...entries,[name,enc.encode('stale')]],'main.tex','latex-dvips'),/陈旧/);
nativeProjectCheck([...entries,['curve.eps',enc.encode('eps')]],'main.tex','latex-dvips');
const classicMeta={...meta,engine:'latex-dvips',versions:{...versions,latex:'TeX Live 2026',dvips:'TeX Live 2026',gs:'10.05.1'},classicPipelineVerified:true};
assert.equal(validateNativeResult(result(classicMeta),classicExpected).classicPipelineVerified,true);
assert.throws(()=>validateNativeResult(result({...classicMeta,classicPipelineVerified:false}),classicExpected),/构建链/);
assert.throws(()=>validateNativeResult(result({...classicMeta,versions}),classicExpected),/构建链/);
const syncBytes=new Uint8Array([31,139,8,0,0]);
assert.deepEqual(validateNativeResult([...result(),['main.synctex.gz',syncBytes]],expected).sync,syncBytes);
assert.equal(validateNativeResult(result(),expected).sync,null);
assert.throws(()=>validateNativeResult([...result(),['main.synctex.gz',new Uint8Array([1,2])]],expected),/SyncTeX/);

const identity={schema:1,instance:'a'.repeat(32),imageId:'sha256:'+'b'.repeat(64)};
const cache=createNativeCache(),scope=await nativeCacheScope(origin,token,identity,hash);
const identityJSON=JSON.stringify(identity);
assert.deepEqual(await nativeCacheIdentity(origin,async(url,opts)=>{
 assert.equal(url,origin+'/rhmath-native/cache-identity');
 assert.equal(opts.method,'POST');assert.equal(opts.headers.Authorization,'Bearer '+token);
 return new Response(identityJSON,{headers:{'Content-Type':'application/json','Content-Length':String(enc.encode(identityJSON).length)}});
},token,signal),identity);
assert.equal(await nativeCacheIdentity(origin,async()=>new Response(null,{status:403}),token,signal),null);
assert.equal(await nativeCacheIdentity(origin,async()=>new Response(identityJSON,{headers:{'Content-Type':'application/json','Content-Length':'999'}}),token,signal),null);
await assert.rejects(()=>nativeCacheScope(origin,token,null,hash),/缓存/);
await compileNativeLocal(origin,async(url,opts)=>{
 assert.equal(opts.headers['X-RHMath-Cache-Instance'],identity.instance);
 return new Response(zipped,{headers:{'Content-Type':'application/zip','Content-Length':String(zipped.length)}});
},token,zipped,expected,signal,jobId,identity);
assert.equal(cache.lookup(scope,expected),null);
assert.equal(cache.store(scope,expected,zipped,validateNativeResult(result(),expected),{reusable:true,warnings:[]}),true);
const cached=cache.lookup(scope,expected);
assert.deepEqual(cached,zipped);
cached[0]=0;
assert.deepEqual(cache.lookup(scope,expected),zipped);
assert.equal(cache.lookup(scope,expected,true),null);
for(const other of [{...expected,engine:'lualatex'},{...expected,main:'other.tex'},{...expected,projectSha256:'0'.repeat(64)}])assert.equal(cache.lookup(scope,other),null);
assert.equal(cache.lookup(await nativeCacheScope(origin,'y'.repeat(43),identity,hash),expected),null);
for(const other of [{...identity,instance:'c'.repeat(32)},{...identity,imageId:'sha256:'+'d'.repeat(64)}])assert.equal(cache.lookup(await nativeCacheScope(origin,token,other,hash),expected),null);
assert.equal(cache.store(scope,expected,zipped,validateNativeResult(result(),expected),{reusable:true,warnings:['版面溢出']}),false);
assert.equal(cache.lookup(scope,expected),null);
assert.equal(createNativeCache(22).store(scope,expected,zipped,validateNativeResult(result(),expected),{reusable:true,warnings:[]}),false);
assert.equal(cache.store(scope,expected,zipped,validateNativeResult(result({...meta,status:'review'}),expected),{reusable:true,warnings:[]}),false);
assert.throws(()=>nativeProjectCheck([...entries,['main.run.xml',enc.encode('x')]],'main.tex','xelatex'));
console.log('Native exact-result session cache, force, scope and quality gate passed.');

for(const name of ['texmf/tex/latex/rhmath/p.sty','texmf/bibtex/bst/rhmath/p.bst','texmf/fonts/opentype/rhmath/p.otf'])assert.equal(nativeTdsFile(name),true);
assert.equal(nativeTdsFile('figures/p.pdf'),false);
for(const name of ['texmf','texmf/ls-R','texmf/web2c/texmf.cnf','texmf/scripts/p.py','texmf/tex/latex/p.sh'])assert.throws(()=>nativeTdsFile(name));
nativeProjectCheck([...entries,['texmf/tex/latex/rhmath/p.sty',enc.encode('test')]],'main.tex','xelatex');
assert.throws(()=>nativeProjectCheck([...entries,['texmf/web2c/texmf.cnf',enc.encode('test')]],'main.tex','xelatex'));

const dep=nativeDependencySummary(['texmf/tex/latex/a.sty','texmf/fonts/opentype/f.otf','texmf/bibtex/bib/a.bib','texmf/web2c/texmf.cnf','plot.mp','sub/plot.asy']);
assert.deepEqual(Object.values(dep).map(x=>x.length),[1,1,1,1,1]);
const gp=[{source:'plot.mp',tool:'metapost'},{source:'diagram.asy',tool:'asymptote'}],pp=['plot.mp','diagram.asy'];
assert.deepEqual(nativeBuildConfig('makeindex',gp,pp,'main.tex'),{schema:1,index:'makeindex',graphics:gp.map(({tool,source})=>({tool,source}))});
assert.throws(()=>nativeBuildConfig('bad',gp,pp,'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',gp,[...pp,'PLOT-1.MPS'],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',gp.slice(0,1),[],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[{...gp[0],tool:'asymptote'}],pp,'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[gp[0],gp[0]],pp,'main.tex'));
assert.throws(()=>nativeBuildConfig('xindy-english',[],['main.ind'],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[{...gp[0],args:['x']}],pp,'main.tex'));
const vectorRows=['diagram.svg','curve.eps'].map(nativeGraphicRow);
assert.deepEqual(vectorRows,[{source:'diagram.svg',tool:'svg-pdf'},{source:'curve.eps',tool:'eps-pdf'}]);
assert.deepEqual(nativeBuildConfig('makeindex',vectorRows,['diagram.svg','curve.eps'],'main.tex').graphics,vectorRows);
assert.deepEqual(nativeDependencySummary(['diagram.svg','curve.eps','nested/other.svg']).graphics,['curve.eps','diagram.svg']);
assert.throws(()=>nativeGraphicRow('../curve.eps'));
assert.throws(()=>nativeBuildConfig('makeindex',vectorRows,['diagram.svg','curve.eps','DIAGRAM.PDF'],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[nativeGraphicRow('main.svg')],['main.svg'],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[nativeGraphicRow('diagram.svg'),nativeGraphicRow('diagram.eps')],['diagram.svg','diagram.eps'],'main.tex'));
assert.throws(()=>nativeBuildConfig('makeindex',[{source:'diagram.svg',tool:'eps-pdf'}],['diagram.svg'],'main.tex'));
console.log('Native visual build manifest and private dependency inventory passed.');

const auxBytes=zipSync({'main.aux':enc.encode('new')},{level:0});
const auxMeta={...meta,auxiliaryRecord:{files:1,bytes:3,omitted:0}};
const auxResult=[...result(auxMeta),['auxiliary.zip',auxBytes]];
assert.deepEqual((await readNativeResult(zipSync(Object.fromEntries(auxResult),{level:0}),expected)).auxiliaryInfo,auxMeta.auxiliaryRecord);
assert.throws(()=>validateNativeResult([...result(),['auxiliary.zip',auxBytes]],expected));
const badAux=zipSync({'main.tex':enc.encode('new')},{level:0});
await assert.rejects(()=>readNativeResult(zipSync(Object.fromEntries([...result(auxMeta),['auxiliary.zip',badAux]]),{level:0}),expected));
await assert.rejects(()=>readNativeResult(zipSync(Object.fromEntries([...result({...auxMeta,auxiliaryRecord:{files:1,bytes:4,omitted:0}}),['auxiliary.zip',auxBytes]]),{level:0}),expected));
console.log('Native auxiliary inspection archive and bounds passed.');

assert.equal(nativeBuildConfig('makeindex',[],[],'main.tex',true).glossaries,true);
assert.throws(()=>nativeBuildConfig('makeindex',[],['main.gls'],'main.tex',true));
assert.throws(()=>nativeBuildConfig('makeindex',[],[],'main.tex','yes'));


assert.equal(nativeBuildConfig('makeindex',[],['sample.py'],'main.tex',false,true).minted,true);
for(const name of ['_minted/a.highlight.minted','.latexminted_config','texmf/.latexminted_config','main.data.minted'])assert.throws(()=>nativeBuildConfig('makeindex',[],[name],'main.tex',false,true),/Minted/);
assert.throws(()=>nativeBuildConfig('makeindex',[],[],'main.tex',false,'yes'));
const mintedExpected={...expected,minted:true};
const mintedMeta={...meta,mintedEnabled:true,mintedVerified:true,versions:{...versions,latexminted:'latexminted 0.5.0'}};
assert.equal(validateNativeResult(result(mintedMeta),mintedExpected).mintedVerified,true);
assert.throws(()=>validateNativeResult(result(mintedMeta),{...expected,minted:false}),/Minted/);
assert.equal(validateNativeResult(result(mintedMeta),expected).mintedVerified,true); // legacy unknown
assert.throws(()=>validateNativeResult(result(),mintedExpected),/Minted/);
assert.throws(()=>validateNativeResult(result({...mintedMeta,mintedVerified:false}),mintedExpected),/Minted/);
assert.throws(()=>validateNativeResult(result({...mintedMeta,versions}),mintedExpected),/Minted/);
assert.equal(validateNativeResult(result({...mintedMeta,status:'review',mintedVerified:false}),mintedExpected).status,'review');
console.log('Native restricted Minted manifest and evidence gate passed.');


for(const engine of ['pdflatex','xelatex','lualatex','latex-dvips']){
 const policy=engine==='lualatex'?'r':'p';
 const e={...expected,engine};
 const m={...meta,engine,fileReadPolicy:policy,fileWritePolicy:'p'};
 if(engine==='latex-dvips')continue; // classic chain has additional version/verification gates
 assert.equal(validateNativeResult(result(m),e).fileReadPolicy,policy);
 assert.throws(()=>validateNativeResult(result({...m,fileReadPolicy:'a'}),e),/访问策略/);
 assert.throws(()=>validateNativeResult(result({...m,fileWritePolicy:'a'}),e),/访问策略/);
}
console.log('Native engine file policy validation passed.');


const depReport={schema:1,recorder:'present',entries:[{kind:'project',path:'main.tex'},{kind:'texlive',path:'tex/latex/base/article.cls'}],externalInputs:3,omitted:0,missing:['missing.sty']};
const depInfo={entries:2,recorder:'present',externalInputs:3,omitted:0,missing:1};
const depEntries=(report=depReport,info=depInfo)=>[...result({...meta,dependencyRecord:info}),['dependencies.json',enc.encode(JSON.stringify(report))]];
assert.deepEqual(validateNativeResult(depEntries(),expected).dependencies,depReport);
assert.deepEqual((await readNativeResult(zipSync(Object.fromEntries(depEntries()),{level:0}),expected)).dependencies,depReport);
assert.throws(()=>validateNativeResult(result({...meta,dependencyRecord:depInfo}),expected),/依赖记录/);
assert.throws(()=>validateNativeResult(depEntries(depReport,{...depInfo,entries:3}),expected),/依赖记录/);
for(const path of ['../a.sty','/etc/passwd','a:b','a//b'])assert.throws(()=>validateNativeResult(depEntries({...depReport,entries:[{kind:'project',path},depReport.entries[1]]}),expected),/依赖记录/);
assert.throws(()=>validateNativeResult(depEntries({...depReport,entries:[depReport.entries[0],depReport.entries[0]]}),expected),/依赖记录/);
assert.throws(()=>validateNativeResult(depEntries({...depReport,missing:['/secret']}),expected),/缺失文件/);
for(const path of ['../secret','chapters/../secret','C:/secret','chapters//a.tex','a\\b','a/','a/.','/secret'])
 assert.throws(()=>validateNativeResult(depEntries({...depReport,missing:[path]}),expected),/缺失文件/);
const nestedMissing=['bib/refs.bib','chapters/缺失.tex','figures/chart.pdf'];
assert.deepEqual(validateNativeResult(depEntries({...depReport,missing:nestedMissing},{...depInfo,missing:3}),expected).dependencies.missing,nestedMissing);
assert.throws(()=>validateNativeResult(depEntries({...depReport,missing:['bib/refs.bib','bib/refs.bib']},{...depInfo,missing:2}),expected),/缺失文件/);

const fontDiagnostics={status:'present',missingGlyphs:2,fontErrors:1,substitutions:0,codepoints:['U+6570','U+1F984'],fontNames:['RHMath Absent Font']};
const fontEntries=d=>[...result({...meta,status:'review',dependencyRecord:depInfo}),['dependencies.json',enc.encode(JSON.stringify({...depReport,fontDiagnostics:d}))]];
assert.deepEqual(validateNativeResult(fontEntries(fontDiagnostics),expected).dependencies.fontDiagnostics,fontDiagnostics);
for(const d of [{...fontDiagnostics,codepoints:['U+D800']},{...fontDiagnostics,codepoints:['U+110000']},{...fontDiagnostics,codepoints:['U+6570','U+6570']},{...fontDiagnostics,fontNames:['/private/font.otf']},{...fontDiagnostics,status:'unavailable'},{...fontDiagnostics,missingGlyphs:-1}])
 assert.throws(()=>validateNativeResult(fontEntries(d),expected),/字体/);
assert.throws(()=>validateNativeResult(depEntries({...depReport,fontDiagnostics}),expected),/字体/);
console.log('Native recorder dependency evidence validation passed.');


const packageReport={...depReport,packageInventory:{status:'available',tlpdbSha256:'a'.repeat(64),packages:[{name:'latex',revision:80101,files:[1]}],unmapped:0,ambiguous:0}};
const packageInfo={...depInfo,packages:1,packageStatus:'available',tlpdbSha256:'a'.repeat(64)};
assert.equal(validateNativeResult(depEntries(packageReport,packageInfo),expected).dependencies.packageInventory.packages[0].revision,80101);
for(const changed of [
 {...packageReport.packageInventory,tlpdbSha256:'bad'},
 {...packageReport.packageInventory,packages:[{name:'latex',revision:80101,files:[0]}]},
 {...packageReport.packageInventory,packages:[{name:'latex',revision:80101,files:[1,1]}]},
 {...packageReport.packageInventory,unmapped:1},
 {...packageReport.packageInventory,packages:[{name:'../latex',revision:80101,files:[1]}]},
])assert.throws(()=>validateNativeResult(depEntries({...packageReport,packageInventory:changed},packageInfo),expected),/原生/);
assert.throws(()=>validateNativeResult(depEntries(packageReport,depInfo),expected),/宏包/);
const unavailableInventory={status:'unavailable',tlpdbSha256:null,packages:[],unmapped:1,ambiguous:0};
assert.equal(validateNativeResult(depEntries({...depReport,packageInventory:unavailableInventory},{...depInfo,packages:0,packageStatus:'unavailable',tlpdbSha256:null}),expected).dependencies.packageInventory.status,'unavailable');
const candidate={file:'missing.sty',packages:[{name:'example',revision:123}],truncated:false};
const candidateReport=rows=>({...packageReport,packageInventory:{...packageReport.packageInventory,missingCandidates:rows}});
assert.deepEqual(validateNativeResult(depEntries(candidateReport([candidate]),packageInfo),expected).dependencies.packageInventory.missingCandidates,[candidate]);
for(const rows of [[],[candidate,candidate],[{...candidate,file:'other.sty'}],[{...candidate,truncated:true}],[{...candidate,packages:[{name:'../evil',revision:1}]}],[{...candidate,packages:[{name:'example',revision:-1}]}],[{...candidate,packages:[...candidate.packages,...candidate.packages]}]])
 assert.throws(()=>validateNativeResult(depEntries(candidateReport(rows),packageInfo),expected),/宏包/);
console.log('Native installed package revision evidence passed.');


const locked={...expected,tlpdbSha256:'a'.repeat(64)};
const {validatePrivateJournal:validateRecoveryRecord}=await import('../cloudflare-rh/src/latex-private-journal.js');
const recoveredLocked=validateRecoveryRecord({schema:1,jobId:'a'.repeat(32),createdAt:1,releaseOnly:false,expected:{...locked,minted:false}}).expected;
assert.equal(recoveredLocked.tlpdbSha256,locked.tlpdbSha256);
assert.equal(recoveredLocked.minted,false);
assert.equal(validateNativeResult(depEntries(packageReport,packageInfo),recoveredLocked).dependencies.packageInventory.tlpdbSha256,locked.tlpdbSha256);
assert.throws(()=>validateNativeResult(result(),recoveredLocked),/锁定/);
assert.throws(()=>validateNativeResult(result(mintedMeta),recoveredLocked),/Minted/);

assert.equal(nativeBuildConfig('makeindex',[],[],'main.tex',false,false,locked.tlpdbSha256).tlpdbSha256,locked.tlpdbSha256);
for(const x of [null,'','A'.repeat(64),'a'.repeat(63),123])assert.throws(()=>nativeBuildConfig('makeindex',[],[],'main.tex',false,false,x),/环境锁定/);
assert.equal(validateNativeResult(depEntries(packageReport,packageInfo),locked).status,'compiled');
assert.throws(()=>validateNativeResult(depEntries(packageReport,packageInfo),{...locked,tlpdbSha256:'b'.repeat(64)}),/锁定/);
assert.throws(()=>validateNativeResult(result(),locked),/锁定/);
console.log('Native environment lock result enforcement passed.');


const {parseNativeFontCatalog,searchNativeFonts}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const fontFixture={schema:1,release:'2026',imageId:'sha256:'+'a'.repeat(64),texliveFiles:Array.from({length:101},(_,i)=>'fonts/opentype/probe/Probe'+i+'.otf'),texliveOmitted:0,fontconfigFaces:[{family:'中文字体',style:'Regular',file:'probe.otf',index:0}],fontconfigOmitted:0};
const loadCatalog=r=>parseNativeFontCatalog(enc.encode(JSON.stringify(r)));
const catalog=loadCatalog(fontFixture);
assert.equal(searchNativeFonts(catalog,'probe','texlive').total,101);
assert.equal(searchNativeFonts(catalog,'probe','texlive').rows.length,100);
assert.equal(searchNativeFonts(catalog,'probe','texlive',100).rows.length,1);
assert.equal(searchNativeFonts(catalog,'中文','fontconfig').total,1);
assert.equal(searchNativeFonts(catalog,'missing').total,0);
for(const changes of [{release:'2025'},{imageId:'bad'},{texliveFiles:['fonts/opentype/../secret.otf']},{texliveFiles:['fonts/opentype/Probe.otf','fonts/opentype/Probe.otf']},{fontconfigFaces:[{family:'A',style:'Regular',file:'/private/secret.ttf',index:0}]},{fontProbes:[{file:'invalid.otf',status:'texlive'}]}])
 assert.throws(()=>loadCatalog({...fontFixture,...changes}),/字体/);
assert.throws(()=>searchNativeFonts(catalog,'','unknown'),/字体/);
console.log('Offline native font catalog validation and search passed.');


const {nativeFontSample,nativeFontCoverage}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const fontSample=nativeFontSample('chinese','U+4E2D, U+10FFFF');
assert.ok(fontSample.includes('\\newfontface\\RHProbe{FandolSong-Regular.otf}'));
assert.equal((fontSample.match(/\\RHCheck\{4E2D\}/g)||[]).length,1);
assert.ok(nativeFontSample('math').includes('\\setmathfont{latinmodern-math.otf}'));
for(const value of ['\\input{secret}','U+D800','U+110000','U+0000','U+FFFD'])assert.throws(()=>nativeFontSample('math',value),/码位/);
assert.throws(()=>nativeFontSample('__proto__'),/样张/);
assert.throws(()=>nativeFontSample('math',Array.from({length:65},(_,i)=>'U+'+(0x1000+i).toString(16)).join(' ')),/64/);
const coverage=nativeFontCoverage(fontSample,'RHMathFontCoverage: U+4E2D PRESENT\nRHMathFontCoverage: U+10FFFF MISSING\n');
assert.equal(coverage.complete,false);
assert.equal(coverage.rows.find(r=>r.codepoint==='U+4E2D').status,'PRESENT');
assert.equal(coverage.rows.find(r=>r.codepoint==='U+10FFFF').status,'MISSING');
assert.throws(()=>nativeFontCoverage(fontSample,'RHMathFontCoverage: U+4E2D PRESENT\nRHMathFontCoverage: U+4E2D MISSING\n'),/重复/);
assert.throws(()=>nativeFontCoverage(fontSample,'RHMathFontCoverage: U+0041 PRESENT\n'),/意外/);
console.log('Standalone native font sample and coverage validation passed.');

const {validateNativeTiming}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const timing={schema:1,elapsedMs:1510,prepareMs:120,buildMs:1300,reviewMs:90,commands:{graphics:{runs:1,ms:300},latexmk:{runs:2,ms:800},glossary:{runs:1,ms:100}}};
assert.deepEqual(validateNativeTiming(timing),timing);
assert.equal(validateNativeTiming(undefined),null);
assert.deepEqual(validateNativeResult(result({...meta,timing}),expected).timing,timing);
for(const bad of [{...timing,elapsedMs:1509},{...timing,prepareMs:-1},{...timing,commands:{...timing.commands,latexmk:{runs:5,ms:800}}},{...timing,commands:{...timing.commands,graphics:{runs:0,ms:300}}},{...timing,commands:{...timing.commands,latexmk:{runs:2,ms:1200}}},{...timing,commands:{...timing.commands,other:{runs:1,ms:0}}}])
 assert.throws(()=>validateNativeTiming(bad),/耗时/);
console.log('Native monotonic timing protocol validation passed.');

const {nativeFileSnapshot,compareNativeSnapshots}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const beforeFiles=[['main.tex',enc.encode('main')],['chapters/one.tex',enc.encode('old')],['refs.bib',enc.encode('old bib')],['unused.tex',enc.encode('unchanged')]];
const afterFiles=[['main.tex',enc.encode('main')],['chapters/one.tex',enc.encode('new')],['figures/new.pdf',enc.encode('new figure')],['unused.tex',enc.encode('unchanged')]];
const beforeSnapshot=await nativeFileSnapshot(beforeFiles,hash),afterSnapshot=await nativeFileSnapshot(afterFiles,hash);
assert.equal(beforeSnapshot.projectSha256,await nativeFingerprint(beforeFiles,hash));
assert.equal((await nativeFileSnapshot([...beforeFiles].reverse(),hash)).projectSha256,beforeSnapshot.projectSha256);
const recorder={recorder:'present',omitted:0,externalInputs:1,entries:[{kind:'project',path:'chapters/one.tex'},{kind:'generated',path:'refs.bib'}]};
const changeReport=compareNativeSnapshots(beforeSnapshot,afterSnapshot,recorder);
assert.equal(changeReport.coverage,'partial');
assert.deepEqual(changeReport.counts,{added:1,modified:1,removed:1,observed:1,unobserved:2});
assert.deepEqual(changeReport.rows,[{path:'chapters/one.tex',change:'modified',observed:true},{path:'figures/new.pdf',change:'added',observed:false},{path:'refs.bib',change:'removed',observed:false}]);
assert.equal(compareNativeSnapshots(beforeSnapshot,afterSnapshot,null).coverage,'unavailable');
assert.deepEqual(compareNativeSnapshots(beforeSnapshot,beforeSnapshot,recorder).rows,[]);
const many=await nativeFileSnapshot(Array.from({length:150},(_,i)=>['new'+i+'.tex',enc.encode('x')]),hash);
const largeDiff=compareNativeSnapshots(await nativeFileSnapshot([],hash),many,null);
assert.equal(largeDiff.counts.added,150);assert.equal(largeDiff.rows.length,100);assert.equal(largeDiff.omitted,50);
console.log('Native per-file snapshot and conservative recorder change report passed.');


const {nativeChapterPreview,nativeChapterEvidence}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const chapterMain=String.raw`\documentclass{book}
\begin{document}
\include{chapters/one}
\include{chapters/two}
\end{document}`;
const chapterEntries=[['main.tex',enc.encode(chapterMain)],['chapters/one.tex',enc.encode('One')],['chapters/two.tex',enc.encode('Two')]];
const draft=nativeChapterPreview(chapterEntries,'main.tex','xelatex','chapters/two');
assert.ok(draft.doc.includes('\\includeonly{chapters/two}\n\\begin{document}'));
assert.equal(new TextDecoder().decode(chapterEntries[0][1]),chapterMain);
assert.equal(draft.entries.length,chapterEntries.length);
assert.notEqual(await nativeFingerprint(draft.entries,hash),await nativeFingerprint(chapterEntries,hash));
assert.deepEqual(draft.otherIncludes,['chapters/one']);
for(const path of ['../one','chapters/two.tex','chapters/absent','chapters/two}\\input{x}'])assert.throws(()=>nativeChapterPreview(chapterEntries,'main.tex','xelatex',path),/章节/);
const conflict=[['main.tex',enc.encode('\\includeonly{chapters/one}\n'+chapterMain)],...chapterEntries.slice(1)];
assert.throws(()=>nativeChapterPreview(conflict,'main.tex','xelatex','chapters/two'),/includeonly/);
const record={recorder:'present',entries:[{kind:'project',path:'chapters/two.tex'}],omitted:0,externalInputs:0};
assert.equal(nativeChapterEvidence(draft,record),'observed');
assert.equal(nativeChapterEvidence(draft,{...record,omitted:1}),'partial');
assert.equal(nativeChapterEvidence(draft,{...record,entries:[...record.entries,{kind:'project',path:'chapters/one.tex'}]}),'other-chapter-observed');
assert.equal(nativeChapterEvidence(draft,null),'unverified');
console.log('Native independent chapter draft and recorder evidence passed.');

const {parseNativePackageCatalog,searchNativePackages,compareNativePackageCatalogs}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const pkg=(name,revision,category='Package')=>({name,revision,category});
const pkgFixture={schema:1,release:'2026',scheme:'scheme-full',imageId:'sha256:'+'a'.repeat(64),tlpdbSha256:'b'.repeat(64),packages:[pkg('scheme-full',1,'Scheme'),pkg('amsmath',10),pkg('ctex',20),pkg('oldpkg',1),pkg('changedcat',1,'Collection')]};
const loadPkg=r=>parseNativePackageCatalog(enc.encode(JSON.stringify(r)));
const pkgBase=loadPkg(pkgFixture);
assert.equal(searchNativePackages(pkgBase,'AMS','Package').rows[0].name,'amsmath');
assert.equal(searchNativePackages(pkgBase,'','Scheme').total,1);
const pkgNext=loadPkg({...pkgFixture,imageId:'sha256:'+'c'.repeat(64),tlpdbSha256:'d'.repeat(64),packages:[pkg('scheme-full',1,'Scheme'),pkg('amsmath',11),pkg('ctex',19),pkg('newpkg',1),pkg('changedcat',1)]});
const pkgDiff=compareNativePackageCatalogs(pkgBase,pkgNext);
assert.deepEqual(pkgDiff.counts,{added:1,removed:1,updated:1,downgraded:1,categoryChanged:1});
assert.equal(pkgDiff.sameImage,false);assert.equal(pkgDiff.sameDatabase,false);
assert.equal(compareNativePackageCatalogs(pkgBase,pkgBase).rows.length,0);
const pkgLarge=loadPkg({...pkgFixture,packages:[pkg('scheme-full',1,'Scheme'),...Array.from({length:150},(_,i)=>pkg('probe'+i,1))]});
assert.equal(searchNativePackages(pkgLarge,'probe').rows.length,100);
assert.equal(searchNativePackages(pkgLarge,'probe','',100).rows.length,50);
for(const bad of [{...pkgFixture,packages:[pkg('amsmath',1)]},{...pkgFixture,packages:[...pkgFixture.packages,pkg('amsmath',2)]},{...pkgFixture,packages:[...pkgFixture.packages,pkg('../invalid',1)]},{...pkgFixture,packages:[...pkgFixture.packages,pkg('bad',-1)]},{...pkgFixture,tlpdbSha256:'bad'}])assert.throws(()=>loadPkg(bad),/宏包/);
console.log('Native installed package catalog and revision comparison passed.');

const {parseNativePackageFileAudit,matchNativePackageFileAudit}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const {parseNativePublicationAudit,matchNativePublicationAudit}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const pubFont={name:'ABCDEF+FandolSong-Regular',embedded:true,subset:true,explicitUnicodeMap:false,object:4,generation:0};
const pubPdf=enc.encode('%PDF-1.7\n'+' '.repeat(110)+'\n%%EOF\n');
const pubReport={schema:1,scope:'pdf-publication-preflight',pdfSha256:await hash(pubPdf),pages:6,expectedPages:6,fonts:[pubFont],fontsWithoutExplicitUnicodeMap:1,markersChecked:3,missingMarkerPositions:[],requireExplicitUnicodeMaps:false,blockers:[],passed:true};
const parsePub=r=>parseNativePublicationAudit(enc.encode(JSON.stringify(r)));
assert.deepEqual(parsePub(pubReport),pubReport);
assert.deepEqual(await matchNativePublicationAudit(parsePub(pubReport),pubPdf,hash),pubReport);
const changedPdf=pubPdf.slice();changedPdf[10]=33;
await assert.rejects(()=>matchNativePublicationAudit(parsePub(pubReport),changedPdf,hash),/SHA-256/);
await assert.rejects(()=>matchNativePublicationAudit(parsePub(pubReport),null,hash),/PDF/);
const pubStrict={...pubReport,requireExplicitUnicodeMaps:true,blockers:['explicit-unicode-maps'],passed:false};
assert.deepEqual(parsePub(pubStrict),pubStrict);
const pubFailed={...pubStrict,pages:5,fonts:[{...pubFont,embedded:false}],missingMarkerPositions:[2,3],blockers:['page-count','font-embedding','text-markers','explicit-unicode-maps']};
assert.deepEqual(parsePub(pubFailed).blockers,pubFailed.blockers);
const pubNoFonts={...pubReport,fonts:[],fontsWithoutExplicitUnicodeMap:0,blockers:['font-embedding'],passed:false};
assert.deepEqual(parsePub(pubNoFonts),pubNoFonts);
assert.equal(parsePub({...pubReport,expectedPages:null,markersChecked:0}).markersChecked,0);
for(const changed of [
 {schema:2},{scope:'other'},{pdfSha256:'a'.repeat(64)+'\n'},
 {pages:0},{pages:10001},{expectedPages:false},{expectedPages:undefined},
 {fonts:[{...pubFont,name:'unsafe\nname'}]},{fonts:[{...pubFont,embedded:1}]},
 {fonts:[{...pubFont,object:-1}]},{fonts:[{...pubFont,generation:65536}]},
 {fontsWithoutExplicitUnicodeMap:0},{markersChecked:65},
 {missingMarkerPositions:[0]},{missingMarkerPositions:[4]},{missingMarkerPositions:[2,2]},
 {missingMarkerPositions:[3,2]},{requireExplicitUnicodeMaps:1},{blockers:['font-embedding']},
 {passed:false},{requireExplicitUnicodeMaps:true},
 {fonts:Array.from({length:4097},()=>pubFont)}]){
 assert.throws(()=>parsePub({...pubReport,...changed}),/PDF 出版预检/);
}
assert.throws(()=>parseNativePublicationAudit(new Uint8Array(4*1024*1024+1)),/4 MiB/);

const auditImage='sha256:'+'b'.repeat(64),auditHash='c'.repeat(64);
const auditCatalog={imageId:auditImage,tlpdbSha256:auditHash,packages:['alpha','beta','gamma','delta'].map(name=>({name,revision:7,category:'Package'}))};
const auditZero={missing:0,outside:0,nonregular:0,unreadable:0};
const auditBase={name:'alpha',revision:7,distributionRunfiles:2,otherRunfiles:0,present:2,omitted:0,problems:auditZero,examples:[],status:'present'};
const auditIssue={...auditBase,name:'beta',present:0,problems:{...auditZero,missing:1,unreadable:1},examples:[{path:'tex/latex/beta/beta.sty',reason:'missing'}],omitted:1,status:'issues'};
const auditOther={...auditBase,name:'gamma',otherRunfiles:1};
const auditNone={...auditBase,name:'delta',distributionRunfiles:0,present:0,status:'not-covered'};
const auditFixture={schema:1,release:'2026',scope:'distribution-runfile-presence',imageId:auditImage,tlpdbSha256:auditHash,packages:[auditIssue,auditBase,auditOther,auditNone]};
const parseAudit=r=>parseNativePackageFileAudit(enc.encode(JSON.stringify(r)));
const auditParsed=parseAudit(auditFixture);
assert.deepEqual(auditParsed.packages.map(p=>p.name),['alpha','beta','delta','gamma']);
const auditMatched=matchNativePackageFileAudit(auditParsed,auditCatalog);
assert.equal(auditMatched.status,'matched');
assert.deepEqual(auditMatched.counts,{present:1,issues:1,uncovered:2});
assert.deepEqual(auditMatched.rows.map(r=>r.coverage),['present','issues','uncovered','uncovered']);
assert.equal(matchNativePackageFileAudit(null,auditCatalog).status,'empty');
assert.equal(matchNativePackageFileAudit(auditParsed,null).status,'catalog-required');
for(const changed of [{imageId:'sha256:'+'f'.repeat(64)},{tlpdbSha256:'f'.repeat(64)}]){
 const mismatch=matchNativePackageFileAudit(auditParsed,{...auditCatalog,...changed});
 assert.equal(mismatch.status,'different-environment');assert.deepEqual(mismatch.rows,[]);
}
for(const packages of [auditCatalog.packages.slice(1),auditCatalog.packages.map(p=>p.name==='alpha'?{...p,revision:8}:p),auditCatalog.packages.map(p=>p.name==='alpha'?{...p,category:'Collection'}:p)]){
 assert.equal(matchNativePackageFileAudit(auditParsed,{...auditCatalog,packages}).status,'catalog-conflict');
}
for(const changed of [{release:'2025'},{scope:'all-files'},{imageId:auditImage+'\n'},{tlpdbSha256:auditHash+'\n'},{packages:[]},{packages:[auditBase,auditBase]},{packages:Array.from({length:33},(_,i)=>({...auditBase,name:'p'+i}))}]){
 assert.throws(()=>parseAudit({...auditFixture,...changed}),/宏包文件审计/);
}
for(const changed of [{revision:-1},{name:'alpha\n'},{status:'issues'},{present:3},{distributionRunfiles:20001,present:20001},{otherRunfiles:20001},{omitted:1},{problems:{...auditZero,other:1}}]){
 assert.throws(()=>parseAudit({...auditFixture,packages:[{...auditBase,...changed}]}),/宏包文件审计/);
}
for(const examples of [[{path:'../secret',reason:'missing'}],[{path:'/secret',reason:'missing'}],[{path:'a',reason:'outside'}],[{path:'a',reason:'missing'},{path:'b',reason:'missing'}],[{path:'a',reason:'missing'},{path:'a',reason:'unreadable'}]]){
 assert.throws(()=>parseAudit({...auditFixture,packages:[{...auditIssue,examples,omitted:2-examples.length}]}),/宏包文件审计/);
}
// Invalid JSON cannot establish the audit scope; selected reports retain the 1 MiB limit.
assert.throws(()=>parseNativePackageFileAudit(new Uint8Array(1024*1024+1)),/JSON 无效/);
assert.throws(()=>parseNativePackageFileAudit(enc.encode(JSON.stringify(auditFixture)+' '.repeat(1024*1024))),/1 MiB/);
assert.throws(()=>parseNativePackageFileAudit(new Uint8Array(32*1024*1024+1)),/32 MiB/);



const {prepareNativeArchive}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const largeEntries=[['main.tex',enc.encode('\\documentclass{article}\\begin{document}Test\\end{document}')],...Array.from({length:150},(_,i)=>['chapters/chapter'+i+'.tex',enc.encode('Chapter '+i)])];
for(const level of [0,6]){
 const archive=zipSync(Object.fromEntries(largeEntries),{level});
 const plan=await prepareNativeArchive(archive,'main.tex','xelatex',hash);
 assert.equal(plan.files,151);
 assert.equal(plan.bytes,largeEntries.reduce((n,[,b])=>n+b.length,0));
 assert.equal(plan.expected.projectSha256,await nativeFingerprint(largeEntries,hash));
}
const bigZip=items=>zipSync(Object.fromEntries(items),{level:0});
for(const bad of [[...largeEntries,['main.aux',enc.encode('old')]], [...largeEntries,['../bad.tex',enc.encode('bad')]],largeEntries.slice(1)]){
 await assert.rejects(()=>prepareNativeArchive(bigZip(bad),'main.tex','xelatex',hash));
}
const nestedPlan=await prepareNativeArchive(bigZip(largeEntries),'chapters/chapter0.tex','xelatex',hash);
assert.equal(nestedPlan.expected.main,'chapters/chapter0.tex');
assert.equal(nestedPlan.expected.projectSha256,await nativeFingerprint(largeEntries,hash));
await assert.rejects(()=>prepareNativeArchive(bigZip([...largeEntries,['chapters/chapter0.pdf',enc.encode('old')]]),'chapters/chapter0.tex','xelatex',hash),/陈旧/);
await assert.rejects(()=>prepareNativeArchive(bigZip(largeEntries),'chapters/../main.tex','xelatex',hash));

const nestedGraphics=[['book/main.tex',enc.encode('source')],['book/diagram.svg',enc.encode('<svg/>')]];
const nestedGraphicRow={tool:'svg-pdf',source:'diagram.svg'};
const nestedGraphicsZip=spec=>bigZip([...nestedGraphics,['rhmath-native-build.json',enc.encode(JSON.stringify({schema:1,...spec}))]]);
assert.equal((await prepareNativeArchive(nestedGraphicsZip({graphics:[nestedGraphicRow]}),'book/main.tex','xelatex',hash)).expected.main,'book/main.tex');
for(const spec of [{graphics:null},{graphics:[{...nestedGraphicRow,source:'../diagram.svg'}]},{graphics:[{...nestedGraphicRow,tool:'eps-pdf'}]},{graphics:[nestedGraphicRow,nestedGraphicRow]},{glossaries:'yes'},{index:'xindy-english'},{minted:'yes'},{index:null}]){
 await assert.rejects(()=>prepareNativeArchive(nestedGraphicsZip(spec),'book/main.tex','xelatex',hash));
}
assert.deepEqual(nativeBuildConfig('makeindex',[nestedGraphicRow],['book/main.tex','book/diagram.svg','diagram.pdf'],'book/main.tex').graphics,[nestedGraphicRow]);
assert.throws(()=>nativeBuildConfig('makeindex',[nestedGraphicRow],['book/main.tex','book/diagram.svg','book/DIAGRAM.PDF/child'],'book/main.tex'),/生成图/);
assert.throws(()=>nativeBuildConfig('makeindex',[nestedGraphicRow],['book/main.tex','diagram.svg'],'book/main.tex'),/绘图源/);


const nestedMintedPaths=['book/main.tex','book/sample.py'];
assert.equal(nativeBuildConfig('makeindex',[],nestedMintedPaths,'book/main.tex',false,true).minted,true);
const nestedMintedZip=extra=>bigZip([...nestedMintedPaths.map(p=>[p,enc.encode('source')]),...extra.map(p=>[p,enc.encode('untrusted')]),['rhmath-native-build.json',enc.encode(JSON.stringify({schema:1,minted:true}))]]);
for(const engine of ['pdflatex','xelatex','lualatex']){
 const plan=await prepareNativeArchive(nestedMintedZip([]),'book/main.tex',engine,hash);
 assert.equal(plan.expected.minted,true);
 assert.equal(plan.expected.engine,engine);
}
await assert.rejects(()=>prepareNativeArchive(nestedMintedZip([]),'book/main.tex','latex-dvips',hash),/Minted/);
for(const path of ['.latexminted_config','book/_minted/x.highlight.minted','other/old.data.minted']){
 assert.throws(()=>nativeBuildConfig('makeindex',[],[...nestedMintedPaths,path],'book/main.tex',false,true),/Minted/);
 await assert.rejects(()=>prepareNativeArchive(nestedMintedZip([path]),'book/main.tex','xelatex',hash),/Minted/);
}
const nestedMp={tool:'metapost',source:'curve.mp'};
const mpPaths=['book/main.tex','book/curve.mp'];
assert.deepEqual(nativeBuildConfig('makeindex',[nestedMp],mpPaths,'book/main.tex').graphics,[nestedMp]);
assert.deepEqual(nativeBuildConfig('makeindex',[nestedMp],[...mpPaths,'plain.mp'],'book/main.tex').graphics,[nestedMp]);
for(const reserved of ['book/plain.mp','book/MPOST.MP','book/plain.mp/child']){
 assert.throws(()=>nativeBuildConfig('makeindex',[nestedMp],[...mpPaths,reserved],'book/main.tex'),/预加载/);
}
assert.throws(()=>nativeBuildConfig('makeindex',[{tool:'metapost',source:'plain.mp'}],['main.tex','plain.mp'],'main.tex'),/预加载/);
const nestedMpArchive=extra=>bigZip([...mpPaths.map(p=>[p,enc.encode('source')]),...extra.map(p=>[p,enc.encode('untrusted')]),['rhmath-native-build.json',enc.encode(JSON.stringify({schema:1,graphics:[nestedMp]}))]]);
assert.equal((await prepareNativeArchive(nestedMpArchive([]),'book/main.tex','xelatex',hash)).expected.main,'book/main.tex');
await assert.rejects(()=>prepareNativeArchive(nestedMpArchive(['book/plain.mp']),'book/main.tex','xelatex',hash),/预加载/);
const lockHash='a'.repeat(64);
const manifest=enc.encode(JSON.stringify({schema:1,minted:true,tlpdbSha256:lockHash}));
const largeLocked=await prepareNativeArchive(bigZip([...largeEntries,['rhmath-native-build.json',manifest]]),'main.tex','xelatex',hash);
assert.equal(largeLocked.expected.minted,true);assert.equal(largeLocked.expected.tlpdbSha256,lockHash);
await assert.rejects(()=>prepareNativeArchive(bigZip([...largeEntries,['rhmath-native-build.json',manifest]]),'main.tex','latex-dvips',hash));
await assert.rejects(()=>prepareNativeArchive(bigZip([largeEntries[0],...Array.from({length:2048},(_,i)=>['f'+i+'.tex',enc.encode('x')])]),'main.tex','xelatex',hash));
console.log('Large native ZIP direct acceptance passed.');


const {openNativeArchive,searchNativeArchiveFiles}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const archiveBrowserEntries=[...largeEntries,['other.tex',enc.encode('另一份中文主文件')],['figures/plot.pdf',enc.encode('%PDF-test')],['binary.tex',new Uint8Array([255,254])],['large.tex',new Uint8Array(1024*1024+1)]];
for(const level of [0,6]){
 const catalog=openNativeArchive(zipSync(Object.fromEntries(archiveBrowserEntries),{level}));
 assert.equal(catalog.files.length,155);
 assert.deepEqual(catalog.mainCandidates,archiveBrowserEntries.map(([path])=>path).filter(path=>path.endsWith('.tex')).sort());
 assert.equal(searchNativeArchiveFiles(catalog,'CHAPTER','text').total,150);
 assert.equal(searchNativeArchiveFiles(catalog,'CHAPTER','text',100).rows.length,50);
 assert.equal(searchNativeArchiveFiles(catalog,'','main').total,154);
 assert.equal(searchNativeArchiveFiles(catalog,'chapter149','main').rows[0].path,'chapters/chapter149.tex');
 assert.equal(searchNativeArchiveFiles(catalog,'chapter149','main').rows[0].mainCandidate,true);
 assert.equal(searchNativeArchiveFiles(catalog,'plot','main').total,0);
 assert.equal(searchNativeArchiveFiles(catalog,'plot','text').total,0);
 assert.equal(await catalog.readText('other.tex'),'另一份中文主文件');
 await assert.rejects(()=>catalog.readText('binary.tex'),/UTF-8/);
 await assert.rejects(()=>catalog.readText('large.tex'),/1 MiB/);
 await assert.rejects(()=>catalog.readText('figures/plot.pdf'),/文本/);
 await assert.rejects(()=>catalog.readText('missing.tex'));
}
const corruptBrowse=zipSync({'main.tex':enc.encode('abc')},{level:0});
const corruptView=new DataView(corruptBrowse.buffer,corruptBrowse.byteOffset,corruptBrowse.byteLength);
corruptBrowse[30+corruptView.getUint16(26,true)+corruptView.getUint16(28,true)]^=1;
const corruptCatalog=openNativeArchive(corruptBrowse);
await assert.rejects(()=>corruptCatalog.readText('main.tex'),/CRC/);
console.log('Large native ZIP directory browsing and lazy verified text read passed.');


const {stageNativeArchiveText,rebuildNativeArchive}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const {inspectArchive:inspectEditedZip,extractArchive:extractEditedZip}=await import('../cloudflare-rh/latex-workbench/quick/zip-reader.mjs');
const editEntries=[...largeEntries,['中文.tex',enc.encode('\uFEFF原文\r\n第二行\r\n')],['figures/binary.pdf',Uint8Array.from({length:2048},(_,i)=>i%256)],['rhmath-native-build.json',enc.encode('{"schema":1}')]];
const getZipRows=b=>inspectEditedZip(b,{maxArchive:22*1024*1024,maxBytes:100*1024*1024,maxFiles:2048,pathOf:x=>x});
for(const level of [0,6]){
 const originalZip=zipSync(Object.fromEntries(editEntries),{level});
 const originalCatalog=openNativeArchive(originalZip);
 const noChange=await stageNativeArchiveText(originalCatalog,new Map(),'中文.tex','\uFEFF原文\n第二行\n');
 assert.equal(noChange.size,0);
 assert.equal(rebuildNativeArchive(originalZip,noChange),originalZip);
 let edits=await stageNativeArchiveText(originalCatalog,noChange,'chapters/chapter149.tex','Changed chapter');
 edits=await stageNativeArchiveText(originalCatalog,edits,'中文.tex','\uFEFF修改后\n第二行\n');
 assert.equal(edits.size,2);
 assert.equal(noChange.size,0);
 const rebuilt=rebuildNativeArchive(originalZip,edits);
 const after=openNativeArchive(rebuilt);
 assert.equal(after.files.length,editEntries.length);
 assert.equal(await after.readText('中文.tex'),'\uFEFF修改后\n第二行\n');
 assert.equal(await after.readText('chapters/chapter149.tex'),'Changed chapter');
 assert.equal(await originalCatalog.readText('chapters/chapter149.tex'),'Chapter 149');
 const oldRows=new Map(getZipRows(originalZip).map(e=>[e.name,e]));
 for(const e of getZipRows(rebuilt))if(!edits.has(e.name)){
  assert.equal(e.method,oldRows.get(e.name).method);
  assert.equal(e.crc,oldRows.get(e.name).crc);
  assert.deepEqual(e.compressed,oldRows.get(e.name).compressed);
 }
 const expectedEntries=editEntries.map(([name,data])=>[name,edits.get(name)??data]);
 const prepared=await prepareNativeArchive(rebuilt,'main.tex','xelatex',hash);
 assert.equal(prepared.expected.projectSha256,await nativeFingerprint(expectedEntries,hash));
 assert.notEqual(prepared.expected.projectSha256,await nativeFingerprint(editEntries,hash));
 assert.deepEqual(new Map(await extractEditedZip(getZipRows(rebuilt))).get('figures/binary.pdf'),editEntries.at(-2)[1]);
 const reverted=await stageNativeArchiveText(originalCatalog,edits,'chapters/chapter149.tex','Chapter 149');
 assert.equal(reverted.size,1);
 await assert.rejects(()=>stageNativeArchiveText(originalCatalog,edits,'figures/binary.pdf','not permitted'),/源码/);
 await assert.rejects(()=>stageNativeArchiveText(originalCatalog,edits,'rhmath-native-build.json','{}'),/源码/);
 await assert.rejects(()=>stageNativeArchiveText(originalCatalog,edits,'main.tex','数'.repeat(400000)),/1 MiB/);
 assert.throws(()=>rebuildNativeArchive(originalZip,new Map([['not-present.tex',enc.encode('x')]])),/修改/);
 assert.throws(()=>rebuildNativeArchive(originalZip,new Map([['main.tex',new Uint8Array(1048577)]])),/修改/);
}
console.log('Large archive edit overlay, preserved compressed streams and rebuilt fingerprint passed.');


const {validateLargeDraft,checkLargeRevision,loadLargeDraft}=await import('../cloudflare-rh/src/latex-large-persistence.js');
const draftSnapshot={schema:1,archive:new Blob([bigZip(largeEntries)],{type:'application/zip'}),name:'book.zip',main:'main.tex',engine:'xelatex',projectSha256:await nativeFingerprint(largeEntries,hash),token:'not persisted'};
assert.deepEqual(Object.keys(validateLargeDraft(draftSnapshot)).sort(),['archive','engine','main','name','projectSha256','schema']);
for(const delta of [{archive:new Blob(['x'])},{main:'../main.tex'},{engine:'unknown'},{name:'a/b.zip'},{projectSha256:'bad'},{schema:2}]){
 assert.throws(()=>validateLargeDraft({...draftSnapshot,...delta}),/草稿格式/);
}
assert.doesNotThrow(()=>checkLargeRevision(null,null));
assert.doesNotThrow(()=>checkLargeRevision({revision:'a'},'a'));
for(const [current,expected] of [[{revision:'a'},null],[{revision:'a'},'b'],[null,'a']])assert.throws(()=>checkLargeRevision(current,expected),/其他标签页/);
if(!globalThis.indexedDB)await assert.rejects(()=>loadLargeDraft(),/IndexedDB/);
console.log('Large draft storage schema and revision policy passed.');


const {createLargeAutosave}=await import('../cloudflare-rh/src/latex-large-persistence.js');
let autoLargeReady=false,autoLargeCalls=0,autoLargeSeq=0;
const autoLargeTimers=new Map();
const autoLargeScheduler=createLargeAutosave({eligible:()=>autoLargeReady,save:()=>{autoLargeCalls++},
 setTimer:(fn,ms)=>{assert.equal(ms,5000);autoLargeTimers.set(++autoLargeSeq,fn);return autoLargeSeq},
 clearTimer:id=>autoLargeTimers.delete(id)});
assert.equal(autoLargeScheduler.schedule(),false);assert.equal(autoLargeTimers.size,0);
autoLargeReady=true;assert.equal(autoLargeScheduler.schedule(),true);
const staleLargeCallback=autoLargeTimers.get(autoLargeSeq);
assert.equal(autoLargeScheduler.schedule(),true);assert.equal(autoLargeTimers.size,1);
staleLargeCallback();assert.equal(autoLargeCalls,0);
let currentLargeCallback=autoLargeTimers.get(autoLargeSeq);autoLargeTimers.delete(autoLargeSeq);
autoLargeReady=false;currentLargeCallback();assert.equal(autoLargeCalls,0);
autoLargeReady=true;autoLargeScheduler.schedule();currentLargeCallback=autoLargeTimers.get(autoLargeSeq);
autoLargeTimers.delete(autoLargeSeq);currentLargeCallback();
assert.equal(autoLargeCalls,1);assert.equal(autoLargeTimers.size,0);
autoLargeScheduler.schedule();currentLargeCallback=autoLargeTimers.get(autoLargeSeq);
autoLargeScheduler.cancel();assert.equal(autoLargeTimers.size,0);currentLargeCallback();assert.equal(autoLargeCalls,1);
console.log('Large archive debounced autosave scheduler passed.');


const {mutateNativeArchive}=await import('../cloudflare-rh/src/latex-native-handoff.js');
for(const level of [0,6]){
 const fixture=zipSync(Object.fromEntries(editEntries),{level});
 const move=(bytes,op)=>mutateNativeArchive(bytes,'main.tex','xelatex',op);
 const added=move(fixture,{kind:'add',path:'chapters/new.tex'});
 assert.equal(await openNativeArchive(added).readText('chapters/new.tex'),'');
 const moved=move(added,{kind:'rename',path:'chapters/chapter149.tex',target:'appendix/final.tex'});
 assert.equal(await openNativeArchive(moved).readText('appendix/final.tex'),'Chapter 149');
 const removed=move(moved,{kind:'delete',path:'chapters/chapter148.tex'});
 const catalog=openNativeArchive(removed);
 assert.equal(catalog.files.length,editEntries.length);
 assert.ok(!catalog.files.some(f=>['chapters/chapter148.tex','chapters/chapter149.tex'].includes(f.path)));
 assert.equal(await openNativeArchive(fixture).readText('chapters/chapter149.tex'),'Chapter 149');
 const expectedRows=editEntries.filter(([name])=>name!=='chapters/chapter148.tex').map(([name,data])=>[name==='chapters/chapter149.tex'?'appendix/final.tex':name,data]);
 expectedRows.push(['chapters/new.tex',new Uint8Array()]);
 assert.equal((await prepareNativeArchive(removed,'main.tex','xelatex',hash)).expected.projectSha256,await nativeFingerprint(expectedRows,hash));
 const beforeRows=new Map(getZipRows(fixture).map(e=>[e.name,e]));
 for(const e of getZipRows(removed))if(e.name!=='chapters/new.tex'){
  const old=beforeRows.get(e.name==='appendix/final.tex'?'chapters/chapter149.tex':e.name);
  assert.deepEqual(e.compressed,old.compressed);assert.equal(e.crc,old.crc);assert.equal(e.method,old.method);
 }
 for(const op of [
  {kind:'delete',path:'main.tex'},{kind:'rename',path:'main.tex',target:'newmain.tex'},
  {kind:'delete',path:'rhmath-native-build.json'},{kind:'add',path:'RHMath-native-build.json'},
  {kind:'rename',path:'chapters/chapter149.tex',target:'../escape.tex'},
  {kind:'rename',path:'chapters/chapter149.tex',target:'main.tex'},
  {kind:'add',path:'MAIN.tex'},{kind:'add',path:'chapters/chapter149.tex/sub.tex'},
  {kind:'add',path:'new.pdf'},{kind:'delete',path:'absent.tex'},
  {kind:'add',path:'main.aux'}
 ])assert.throws(()=>move(fixture,op));
}
console.log('Large native structural file operations passed.');


const {planNativeAttachments,appendNativeAttachments}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const attachmentFile=(name,data)=>({name,size:data.length,arrayBuffer:async()=>data.slice().buffer});
const attachmentA=Uint8Array.from([0,255,13,42,128]);
const attachmentB=enc.encode('中文附件\n');
for(const level of [0,6]){
 const baseZip=zipSync(Object.fromEntries(editEntries),{level});
 const batch=[attachmentFile('图.pdf',attachmentA),attachmentFile('notes.txt',attachmentB)];
 const plan=planNativeAttachments(baseZip,'main.tex','xelatex',batch,'appendix');
 assert.deepEqual(plan.paths,['appendix/图.pdf','appendix/notes.txt']);
 assert.equal(plan.addedSize,attachmentA.length+attachmentB.length);
 const appended=await appendNativeAttachments(baseZip,'main.tex','xelatex',batch,'appendix');
 assert.equal(appended.length,plan.zipSize);
 const resultRows=new Map(await extractEditedZip(getZipRows(appended)));
 assert.deepEqual(resultRows.get('appendix/图.pdf'),attachmentA);
 assert.deepEqual(resultRows.get('appendix/notes.txt'),attachmentB);
 for(const [name,data] of editEntries)assert.deepEqual(resultRows.get(name),data);
 const sourceRows=new Map(getZipRows(baseZip).map(e=>[e.name,e]));
 for(const e of getZipRows(appended))if(sourceRows.has(e.name))assert.deepEqual(e.compressed,sourceRows.get(e.name).compressed);
 const expectedRows=[...editEntries,['appendix/图.pdf',attachmentA],['appendix/notes.txt',attachmentB]];
 assert.equal((await prepareNativeArchive(appended,'main.tex','xelatex',hash)).expected.projectSha256,await nativeFingerprint(expectedRows,hash));
 assert.equal(openNativeArchive(baseZip).files.length,editEntries.length);
 for(const [files,prefix] of [
  [[attachmentFile('main.tex',attachmentB)],''],
  [[attachmentFile('MAIN.tex',attachmentB)],''],
  [[attachmentFile('main.pdf',attachmentA)],''],
  [[attachmentFile('rhmath-native-build.json',attachmentB)],''],
  [[attachmentFile('x.aux',attachmentB)],''],
  [[attachmentFile('../x',attachmentB)],''],
  [[attachmentFile('x.pdf',attachmentA)],'../figures'],
  [[attachmentFile('x.pdf',attachmentA)],'main.tex'],
  [[attachmentFile('a.pdf',attachmentA),attachmentFile('A.pdf',attachmentA)],'figures'],
  [[attachmentFile('x.pdf',attachmentA)],'texmf/fonts/opentype/local'],
  [[{name:'oversized.bin',size:64*1024*1024+1}],''],
  [[{name:'large.bin',size:22*1024*1024}],'']
 ])assert.throws(()=>planNativeAttachments(baseZip,'main.tex','xelatex',files,prefix));
 await assert.rejects(()=>appendNativeAttachments(baseZip,'main.tex','xelatex',[
  batch[0],{name:'bad.bin',size:5,arrayBuffer:async()=>new Uint8Array(1).buffer}
 ],'appendix'),/大小/);
 await assert.rejects(()=>appendNativeAttachments(baseZip,'main.tex','xelatex',[
  batch[0],{name:'bad.bin',size:5,arrayBuffer:async()=>{throw Error('read failed')}}
 ],'appendix'),/read failed/);
}
console.log('Large native attachment batch admission and preservation passed.');


const {planNativeReferenceMove}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const refMoveSource="\\input{chapters/old}\n\\input{./chapters/old.tex}\n% \\input{chapters/old}\n\\verb|\\input{chapters/old}|\n\\begin{verbatim}\n\\input{chapters/old}\n\\end{verbatim}\n\\input{\\chapterpath}\n";
const refMoveFixture=[['main.tex',enc.encode(refMoveSource)],['chapters/old.tex',enc.encode('Original chapter')],['more.tex',enc.encode('\uFEFF\\include{chapters/old}\r\n')],['figures/raw.pdf',new Uint8Array([0,255,2,3])]];
for(const level of [0,6]){
 const beforeZip=zipSync(Object.fromEntries(refMoveFixture),{level});
 const plan=await planNativeReferenceMove(beforeZip,'main.tex','xelatex','chapters/old.tex','appendix/new.tex');
 assert.equal(plan.count,3);assert.equal(plan.scanned,3);assert.equal(plan.details.length,2);
 const catalog=openNativeArchive(plan.bytes);
 const expectedMain=refMoveSource.replace('\\input{chapters/old}','\\input{appendix/new}').replace('\\input{./chapters/old.tex}','\\input{./appendix/new.tex}');
 assert.equal(await catalog.readText('main.tex'),expectedMain);
 assert.equal(await catalog.readText('more.tex'),'\uFEFF\\include{appendix/new}\r\n');
 assert.equal(await catalog.readText('appendix/new.tex'),'Original chapter');
 assert.ok(!catalog.files.some(f=>f.path==='chapters/old.tex'));
 const expectedRows=[['main.tex',enc.encode(expectedMain)],['appendix/new.tex',refMoveFixture[1][1]],['more.tex',enc.encode('\uFEFF\\include{appendix/new}\r\n')],refMoveFixture[3]];
 assert.equal((await prepareNativeArchive(plan.bytes,'main.tex','xelatex',hash)).expected.projectSha256,await nativeFingerprint(expectedRows,hash));
 const oldRows=new Map(getZipRows(beforeZip).map(e=>[e.name,e]));
 const newRows=new Map(getZipRows(plan.bytes).map(e=>[e.name,e]));
 assert.deepEqual(newRows.get('figures/raw.pdf').compressed,oldRows.get('figures/raw.pdf').compressed);
 assert.deepEqual(newRows.get('appendix/new.tex').compressed,oldRows.get('chapters/old.tex').compressed);
 assert.equal(await openNativeArchive(beforeZip).readText('main.tex'),refMoveSource);
 assert.equal(plan.details.find(d=>d.path==='main.tex').examples[0].line,1);
 // Unicode paths are supported; TeX-special and traversal paths remain forbidden.
 const unicodePlan=await planNativeReferenceMove(beforeZip,'main.tex','xelatex','chapters/old.tex','中文/other.tex');
 assert.equal(unicodePlan.count,3);
 const unicodeCatalog=openNativeArchive(unicodePlan.bytes);
 assert.equal(await unicodeCatalog.readText('中文/other.tex'),'Original chapter');
 assert.equal(await unicodeCatalog.readText('main.tex'),refMoveSource.replace('\\input{chapters/old}','\\input{中文/other}').replace('\\input{./chapters/old.tex}','\\input{./中文/other.tex}'));
 assert.equal(await unicodeCatalog.readText('more.tex'),'\uFEFF\\include{中文/other}\r\n');
 assert.ok(!unicodeCatalog.files.some(f=>f.path==='chapters/old.tex'));
 for(const [from,to] of [['main.tex','other.tex'],['chapters/old.tex','x/other.pdf'],['chapters/old.tex','x/other name.tex'],['chapters/old.tex','../other.tex'],['chapters/old.tex','more.tex']])await assert.rejects(()=>planNativeReferenceMove(beforeZip,'main.tex','xelatex',from,to));
}
const refMoveBadUtf8=zipSync(Object.fromEntries([...refMoveFixture,['bad.sty',new Uint8Array([255])]]),{level:0});
await assert.rejects(()=>planNativeReferenceMove(refMoveBadUtf8,'main.tex','xelatex','chapters/old.tex','new.tex'),/非 UTF-8/);
const refMoveTooMany=zipSync(Object.fromEntries([['main.tex',enc.encode('\\input{chapters/old}\n'.repeat(501))],...refMoveFixture.slice(1)]),{level:0});
await assert.rejects(()=>planNativeReferenceMove(refMoveTooMany,'main.tex','xelatex','chapters/old.tex','new.tex'),/500/);
console.log('Large archive literal reference move plan passed.');


const {locateLargeSync,sourceLineRange,sourceLine:largeSourceLine,nativeSyncText}=await import('../cloudflare-rh/src/latex-sync.js');
const {forwardPoint:largeForwardPoint,reversePoint:largeReversePoint}=await import('../cloudflare-rh/latex-workbench/quick/synctex.mjs');
const {gzipSync:largeSyncGzip}=await import('node:zlib');
const largeSyncFixture=[
 'SyncTeX Version:1','Input:1:/work/project/./main.tex','Input:2:/work/project/chapters/one.tex',
 'Input:3:/work/project/chapters/two.tex','Input:4:/external/chapters/two.tex',
 'Input:5:/work/project/figures/raw.pdf','Output:pdf','Magnification:1000','Unit:1','X Offset:0','Y Offset:0',
 'Content:','{1','x2,2:18422144,9853921','x4,2:18500000,9853921','x5,1:18000000,9800000','}1',
 '{2','x3,2:18211807,9983353','}2'
].join('\n');
const largeSyncCatalog={files:[{path:'main.tex',readable:true},{path:'chapters/one.tex',readable:true},{path:'chapters/two.tex',readable:true},{path:'figures/raw.pdf',readable:false}]};
const largeSyncDecoded=await nativeSyncText(largeSyncGzip(enc.encode(largeSyncFixture)));
assert.equal(largeSyncDecoded.raw,largeSyncFixture);
const largeSyncLocations=locateLargeSync(largeSyncDecoded.raw,largeSyncCatalog,'main.tex','xelatex');
assert.deepEqual(largeSyncLocations.paths,['chapters/one.tex','chapters/two.tex']);
assert.equal(largeSyncLocations.points.length,2);
for(const [path,page] of [['chapters/one.tex',1],['chapters/two.tex',2]]){
 const hit=largeForwardPoint(largeSyncLocations.points,path,2);
 assert.equal(hit.page,page);
 assert.equal(largeReversePoint(largeSyncLocations.points,page,hit.x,hit.y).path,path);
}
assert.equal(locateLargeSync(largeSyncFixture,largeSyncCatalog,'main.tex','latex-dvips').points.length,0);
assert.equal(locateLargeSync(largeSyncFixture.replace('Unit:1','Unit:2'),largeSyncCatalog,'main.tex','xelatex').points.length,0);
assert.equal(locateLargeSync(largeSyncFixture,largeSyncCatalog,'missing.tex','xelatex').points.length,0);
assert.equal(locateLargeSync(null,largeSyncCatalog,'main.tex','xelatex').points.length,0);
assert.equal(locateLargeSync(largeSyncFixture.replace('Input:4:/external/chapters/two.tex','Input:4:/external/main.tex'),largeSyncCatalog,'main.tex','xelatex').points.length,0);
assert.deepEqual(sourceLineRange('甲\r\n乙\n',1),{start:0,end:1});
assert.deepEqual(sourceLineRange('甲\r\n乙\n',2),{start:3,end:4});
assert.equal(largeSourceLine('甲\r\n乙\n',3),2);
assert.equal(sourceLineRange('x',2),null);
assert.equal(sourceLineRange('x',0),null);
assert.equal(largeReversePoint(largeSyncLocations.points,1,0,0),null);
console.log('Large project snapshot SyncTeX mapping passed.');


const {createSyncIndex}=await import('../cloudflare-rh/latex-workbench/quick/synctex.mjs');
const stressSyncPoints=Array.from({length:150000},(_,i)=>({
 path:'chapters/c'+Math.floor(i/750)+'.tex',line:Math.floor((i%750)/3)+1,
 page:Math.floor(i/150)+1,x:40+(i%15)*36,y:80+Math.floor((i%150)/15)*48,kind:['h','g','x'][i%3]
}));
const stressSyncIndex=createSyncIndex(stressSyncPoints);
assert.equal(stressSyncIndex.size,150000);
assert.equal(stressSyncIndex.fileCount,200);
assert.equal(stressSyncIndex.pageCount,1000);
for(let i=0;i<1000;i++){
 const p=stressSyncPoints[(i*7919)%stressSyncPoints.length];
 assert.equal(stressSyncIndex.forward(p.path,p.line),largeForwardPoint(stressSyncPoints,p.path,p.line));
}
for(let i=0;i<1000;i++){
 const p=stressSyncPoints[(i*7907)%stressSyncPoints.length],x=p.x+(i%11)-5,y=p.y+(i%9)-4,r=[1,12,26,32,80,500][i%6];
 assert.equal(stressSyncIndex.reverse(p.page,x,y,r),largeReversePoint(stressSyncPoints,p.page,x,y,r));
}
const tieSyncPoints=[
 {path:'a.tex',line:1,page:1,x:33,y:32,kind:'h'},
 {path:'a.tex',line:1,page:1,x:31,y:32,kind:'g'},
 {path:'a.tex',line:1,page:2,x:32,y:32,kind:'x'},
 {path:'a.tex',line:1,page:3,x:32,y:32,kind:'x'}
];
const tieSyncIndex=createSyncIndex(tieSyncPoints);
assert.equal(tieSyncIndex.forward('a.tex',1),tieSyncPoints[2]);
assert.equal(tieSyncIndex.reverse(1,32,32),tieSyncPoints[0]);
assert.equal(tieSyncIndex.reverse(1,32,32,1),null);
assert.equal(tieSyncIndex.reverse(4,32,32),null);
assert.equal(tieSyncIndex.reverse(1,32,32,0),null);
assert.equal(tieSyncIndex.forward('a.tex',2),null);
assert.equal(tieSyncIndex.reverse(1,32,32,Infinity),tieSyncPoints[0]);
assert.equal(createSyncIndex([]).size,0);
assert.throws(()=>createSyncIndex([...stressSyncPoints,stressSyncPoints[0]]),/超限/);
assert.throws(()=>createSyncIndex([{...tieSyncPoints[0],x:NaN}]),/无效/);
const parsedLargeIndex=createSyncIndex(largeSyncLocations.points);
for(const path of largeSyncLocations.paths)assert.equal(parsedLargeIndex.forward(path,2),largeForwardPoint(largeSyncLocations.points,path,2));
console.log('SyncTeX indexed query parity: 150000 points, 1000 pages, 200 files.');


const {privateNativeCacheIdentity,privateNativeCacheScope}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const privateCacheOrigin='https://latex.example.test',privateCacheToken='t'.repeat(48);
const privateCacheId={schema:1,instance:'a'.repeat(32),imageId:'sha256:'+'b'.repeat(64)};
const privateIdentityResponse=(value,status=200,delta={})=>{
 const text=JSON.stringify(value);
 return new Response(text,{status,headers:{'Content-Type':'application/json','Content-Length':String(enc.encode(text).length),...delta}});
};
let privateIdentityRequests=0;
const observedPrivateIdentity=await privateNativeCacheIdentity(privateCacheOrigin,async(url,opts)=>{
 privateIdentityRequests++;
 assert.equal(url,privateCacheOrigin+'/rhmath-private-native/cache-identity');
 assert.equal(opts.method,'POST');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
 assert.equal(opts.cache,'no-store');assert.equal(opts.headers.Authorization,'Bearer '+privateCacheToken);
 return privateIdentityResponse(privateCacheId);
},privateCacheToken,undefined);
assert.deepEqual(observedPrivateIdentity,privateCacheId);
assert.equal(privateIdentityRequests,1);
for(const fetcher of [
 async()=>privateIdentityResponse(privateCacheId,409),
 async()=>privateIdentityResponse({...privateCacheId,instance:'invalid'}),
 async()=>privateIdentityResponse(privateCacheId,200,{'Content-Length':'999'}),
 async()=>privateIdentityResponse(privateCacheId,200,{'Content-Type':'text/plain'}),
 async()=>{throw Error('offline')}
])assert.equal(await privateNativeCacheIdentity(privateCacheOrigin,fetcher,privateCacheToken),null);
assert.equal(await privateNativeCacheIdentity('http://example.test',()=>{throw Error('no request')},privateCacheToken),null);
const privateScope=await privateNativeCacheScope(privateCacheOrigin,privateCacheToken,privateCacheId,hash);
for(const [origin,token,id] of [
 ['https://other.example.test',privateCacheToken,privateCacheId],
 [privateCacheOrigin,'u'.repeat(48),privateCacheId],
 [privateCacheOrigin,privateCacheToken,{...privateCacheId,instance:'c'.repeat(32)}],
 [privateCacheOrigin,privateCacheToken,{...privateCacheId,imageId:'sha256:'+'d'.repeat(64)}]
])assert.notEqual(await privateNativeCacheScope(origin,token,id,hash),privateScope);
const {privateNativeRequest:cachePrivateRequest}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const privateCacheJob='e'.repeat(32);
await cachePrivateRequest(privateCacheOrigin,async(url,opts)=>{
 assert.equal(url,privateCacheOrigin+'/rhmath-private-native/submit');
 assert.equal(opts.headers['X-RHMath-Cache-Instance'],privateCacheId.instance);
 return privateIdentityResponse({status:'accepted',job:privateCacheJob},202);
},privateCacheToken,privateCacheJob,'submit',undefined,zipSync({'main.tex':enc.encode('abc')}),expected,privateCacheId);
await assert.rejects(()=>cachePrivateRequest(privateCacheOrigin,()=>{throw Error('no request')},privateCacheToken,privateCacheJob,'submit',undefined,zipSync({'main.tex':enc.encode('abc')}),expected,{...privateCacheId,instance:'bad'}),/身份/);
const privateReuseCache=createNativeCache();
const reusablePrivateZip=zipSync(Object.fromEntries(result()),{level:0}),reusablePrivateResult=await readNativeResult(reusablePrivateZip,expected);
assert.equal(privateReuseCache.store(privateScope,expected,reusablePrivateZip,reusablePrivateResult,{reusable:true,warnings:[]}),true);
assert.deepEqual(privateReuseCache.lookup(privateScope,expected),reusablePrivateZip);
assert.equal(privateReuseCache.lookup(privateScope,{...expected,projectSha256:'0'.repeat(64)}),null);
assert.equal(privateReuseCache.lookup(privateScope,{...expected,engine:'lualatex'}),null);
assert.equal(privateReuseCache.lookup('0'.repeat(64),expected),null);
privateReuseCache.clear();assert.equal(privateReuseCache.lookup(privateScope,expected),null);
console.log('Private native exact-input cache identity and invalidation passed.');


// Missing-file evidence never triggers tlmgr, even for a registered package.
const {nativeMissingPackageReview:reviewMissing}=await import('../cloudflare-rh/src/latex-native-handoff.js');
const reviewPkg={name:'alpha',revision:9,category:'Package'};
const reviewHash='a'.repeat(64);
const reviewCatalog={tlpdbSha256:reviewHash,packages:[reviewPkg]};
const reviewDeps={missing:['alpha.sty','alpha2.sty','both.sty','absent.sty','sections/proof.tex','legacy.sty'],packageInventory:{
 status:'available',tlpdbSha256:reviewHash,missingCandidates:[
 {file:'alpha.sty',packages:[{name:'alpha',revision:9}],truncated:false},
 {file:'alpha2.sty',packages:[{name:'alpha',revision:9}],truncated:false},
 {file:'both.sty',packages:[{name:'alpha',revision:9},{name:'beta',revision:3}],truncated:false},
 {file:'absent.sty',packages:[],truncated:false}
 ]}};
const reviewOut=reviewMissing(reviewDeps,reviewCatalog);
assert.equal(reviewOut.status,'matched');
assert.deepEqual(reviewOut.repairCandidates,['alpha']);
assert.deepEqual(reviewOut.rows.map(r=>r.status),['registered-candidate','registered-candidate','ambiguous','unmapped','project-path','no-evidence']);
assert.deepEqual(reviewMissing(reviewDeps,null).repairCandidates,[]);
assert.equal(reviewMissing(reviewDeps,null).status,'catalog-required');
assert.equal(reviewMissing(reviewDeps,{...reviewCatalog,tlpdbSha256:'b'.repeat(64)}).status,'different-database');
assert.deepEqual(reviewMissing(reviewDeps,{...reviewCatalog,tlpdbSha256:'b'.repeat(64)}).repairCandidates,[]);
assert.equal(reviewMissing(reviewDeps,{...reviewCatalog,packages:[]}).rows[0].status,'catalog-conflict');
assert.equal(reviewMissing(reviewDeps,{...reviewCatalog,packages:[{...reviewPkg,revision:10}]}).rows[0].status,'catalog-conflict');
assert.equal(reviewMissing(reviewDeps,{...reviewCatalog,packages:[{...reviewPkg,category:'Collection'}]}).rows[0].status,'not-individual');
assert.equal(reviewMissing({...reviewDeps,packageInventory:{status:'unavailable'}},reviewCatalog).status,'unavailable');
assert.equal(reviewMissing({missing:[]},reviewCatalog).status,'empty');
console.log('Native missing package review: database matching, ambiguity, project paths, revisions and candidate deduplication passed.');

const resourceParser=(await import('../cloudflare-rh/src/latex-native-handoff.js')).parseNativePackageCatalog;
const resourceIdentity={schema:1,release:'2026',scheme:'scheme-full',imageId:'sha256:'+'a'.repeat(64),tlpdbSha256:'b'.repeat(64),packages:[{name:'scheme-full',revision:1,category:'Scheme'},{name:'ctex',revision:5,category:'Package'}]};
const resourceRow={name:'ctexbook.cls',path:'tex/latex/ctex/ctexbook.cls',package:'ctex',revision:5,present:true};
const resourceEncode=new TextEncoder();
const readResources=report=>resourceParser(resourceEncode.encode(JSON.stringify(report)));
assert.equal(readResources(resourceIdentity).resources,undefined);
assert.deepEqual(readResources({...resourceIdentity,resources:[resourceRow]}).resources,[resourceRow]);
assert.equal(readResources({...resourceIdentity,resources:[{...resourceRow,present:false}]}).resources[0].present,false);
for(const row of [{...resourceRow,revision:6},{...resourceRow,package:'scheme-full'},{...resourceRow,package:'unknown'},{...resourceRow,path:'../ctexbook.cls'},{...resourceRow,name:'different.cls'},{...resourceRow,present:1},{...resourceRow,name:'bad.exe',path:'tex/bad.exe'}])assert.throws(()=>readResources({...resourceIdentity,resources:[row]}),/资源文件索引/);
assert.throws(()=>readResources({...resourceIdentity,resources:[resourceRow,resourceRow]}),/重复/);
assert.deepEqual(readResources({...resourceIdentity,resources:[]}).resources,[]);

const publicationNames=['ctexart.cls','ctexbook.cls','elegantbook.cls','elegantnote.cls','elegantpaper.cls','amsmath.sty','amsthm.sty','amssymb.sty','fontspec.sty','xeCJK.sty','unicode-math.sty','hyperref.sty','tikz.sty','pgfplots.sty','biblatex.sty','imakeidx.sty','geometry.sty','fancyhdr.sty','plain.bst'];
const publicationRows=publicationNames.map(name=>name==='ctexbook.cls'?{...resourceRow,program:'xelatex',status:'resolved',present:undefined}:{name,program:name.endsWith('.bst')?'bibtex':'xelatex',status:'not-found'});
delete publicationRows[1].present;
const publicationReport={...resourceIdentity,resources:[resourceRow],publicationLookup:{profile:'zh-math-xelatex-v1',rows:publicationRows}};
assert.equal(readResources(publicationReport).publicationLookup.rows.length,19);
assert.equal(readResources(publicationReport).publicationLookup.rows[1].package,'ctex');
assert.equal(readResources(publicationReport).publicationLookup.rows[18].program,'bibtex');
for(const change of [{status:'resolved'},{program:'lualatex'},{name:'unexpected.cls'},{status:'unknown'},{path:'/secret'}]){
 const rows=publicationRows.map((row,i)=>i===0?{...row,...change}:row);
 assert.throws(()=>readResources({...publicationReport,publicationLookup:{...publicationReport.publicationLookup,rows}}),/中文出版资源解析/);
}
assert.throws(()=>readResources({...publicationReport,resources:[]}),/归属/);
assert.throws(()=>readResources({...publicationReport,resources:[{...resourceRow,present:false}]}),/归属/);
assert.throws(()=>readResources({...publicationReport,resources:undefined}),/缺少资源目录/);
assert.throws(()=>readResources({...publicationReport,publicationLookup:{profile:'zh-math-xelatex-v1',rows:publicationRows.slice(1)}}),/格式/);
