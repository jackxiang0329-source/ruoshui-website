import {nativeMainPath,nativeGraphicsSources} from './latex-private-journal.js';
// Local native-job handoff. SHA-256 binds content, not the identity of the producer.
import {rewriteLiteralPaths} from './latex-project.js';
import {inspectArchive,extractArchive,zipCrc32} from '../latex-workbench/quick/zip-reader.mjs';
const MiB=1024*1024,encoder=new TextEncoder();
const engines=new Set(['pdflatex','xelatex','lualatex','latex-dvips']);
const limits=new Map([['result.json',64*1024],['main.log',16*MiB],['build.log',16*MiB],['main.pdf',64*MiB],['main.synctex.gz',16*MiB],['auxiliary.zip',9*MiB],['dependencies.json',MiB]]);
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
const tdsRules=new Map([
 ['tex',new Set(['tex','sty','cls','def','cfg','clo','fd','ldf','bbx','cbx','lbx','tikz','lua'])],
 ['bibtex/bib',new Set(['bib'])],['bibtex/bst',new Set(['bst'])],
 ['fonts/opentype',new Set(['otf'])],['fonts/truetype',new Set(['ttf','ttc'])],
 ['fonts/type1',new Set(['pfb','pfa'])],['fonts/tfm',new Set(['tfm'])],
 ['fonts/vf',new Set(['vf'])],['fonts/enc',new Set(['enc'])],['fonts/map',new Set(['map'])]
]);
export function nativeTdsFile(name){
 if(name==='texmf')throw Error('texmf 必须是目录。');
 if(!name.startsWith('texmf/'))return false;
 const relative=name.slice(6),extension=relative.split('.').at(-1).toLowerCase();
 for(const [prefix,extensions] of tdsRules)if(relative.startsWith(prefix+'/')&&extensions.has(extension))return true;
 throw Error('不支持的工程私有 TEXMF 文件：'+name);
}
export function nativeProjectCheck(entries,main,engine){
 if(!engines.has(engine)||!nativeMainPath(main))throw Error('原生编译需明确引擎及 ASCII 相对路径 .tex 主文件。');
 if(!entries.some(([name])=>name===main))throw Error('原生工程缺少主文件。');
 const names=new Set(),portable=new Map();
 for(const [name,bytes] of entries){
  if(typeof name!=='string'||name.normalize('NFC')!==name||!(bytes instanceof Uint8Array)||names.has(name.toLowerCase()))throw Error('原生工程文件无效或重名。');
  names.add(name.toLowerCase());
  if(engine==='latex-dvips'&&['.dvi','.ps'].some(s=>name.toLowerCase()===main.slice(0,-4).toLowerCase()+s))throw Error('请先移除陈旧主文件 DVI/PostScript：'+name);
  nativeTdsFile(name);
  if(!name||name.startsWith('/')||/[\x00-\x1f\x7f\\:*?"<>|]/.test(name)||encoder.encode(name).length>512||name.split('/').length>20||name.split('/').some(p=>!p||p==='.'||p==='..'||/[. ]$/.test(p)||encoder.encode(p).length>240))throw Error('原生工程路径无效：'+name);
  const parts=name.split('/');
  for(let i=1;i<=parts.length;i++){
   const prefix=parts.slice(0,i).join('/'),directory=i<parts.length,key=prefix.toLowerCase(),previous=portable.get(key);
   if(previous&&(previous.prefix!==prefix||previous.directory!==directory))throw Error('原生工程路径大小写或文件目录冲突：'+prefix);
   portable.set(key,{prefix,directory});
  }
  if(/\.(?:aux|log|fls|fdb_latexmk|synctex|toc|xdv|bcf|lof|lot|out|idx|ind|ilg|blg|glo|gls|glg|acn|acr|alg)$/i.test(name)||/\.(?:synctex\.gz|run\.xml)$/i.test(name)||name.toLowerCase()===main.replace(/\.tex$/,'.pdf').toLowerCase())throw Error('请先移除陈旧编译产物：'+name);
 }
}
export async function nativeFileSnapshot(entries,hash=digest){
 const files=new Map(),rows=[];
 for(const [name,bytes] of entries){
  const sha=await hash(bytes);
  files.set(name,{bytes:bytes.byteLength,sha});
  rows.push(hex(encoder.encode(name))+':'+bytes.byteLength+':'+sha+'\n');
 }
 const projectSha256=await hash(encoder.encode('RHMath-native-project-v1\n'+rows.sort().join('')));
 return {files,projectSha256};
}
export async function nativeFingerprint(entries,hash=digest){
 return (await nativeFileSnapshot(entries,hash)).projectSha256;
}

// Recorder evidence is only a last-pass observation, never a permission
// to skip a full build, even for files that were not observed.
export function compareNativeSnapshots(previous,current,dependencies){
 const observed=new Set((dependencies?.entries||[]).filter(e=>e.kind==='project').map(e=>e.path));
 const coverage=dependencies?.recorder==='present'?(dependencies.omitted||dependencies.externalInputs?'partial':'observed'):'unavailable';
 const rows=[],counts={added:0,modified:0,removed:0,observed:0,unobserved:0};
 const names=new Set([...previous.files.keys(),...current.files.keys()]);
 for(const path of [...names].sort()){
  const a=previous.files.get(path),b=current.files.get(path);
  const change=!a?'added':!b?'removed':a.sha!==b.sha||a.bytes!==b.bytes?'modified':null;
  if(!change)continue;
  const seen=observed.has(path);
  counts[change]++;counts[seen?'observed':'unobserved']++;
  if(rows.length<100)rows.push({path,change,observed:seen});
 }
 return {coverage,counts,rows,omitted:counts.added+counts.modified+counts.removed-rows.length};
}

function dependencyPath(path){
 return typeof path==='string'&&path.length>0&&path.normalize('NFC')===path&&!path.startsWith('/')&&!/[\x00-\x1f\x7f\\:*?"<>|]/.test(path)&&encoder.encode(path).length<=512&&path.split('/').length<=20&&path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[. ]$/.test(p)&&encoder.encode(p).length<=240);
}
export function validatePackageInventory(r,info){
 const inv=r.packageInventory,hasInfo=['packages','packageStatus','tlpdbSha256'].some(k=>Object.hasOwn(info,k));
 if(inv===undefined&&!hasInfo)return null;
 const n=r.entries.filter(e=>e.kind==='texlive').length;
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=n;
 if(!inv||!['available','unavailable'].includes(inv.status)||!Array.isArray(inv.packages)||inv.packages.length>n||!count(inv.unmapped)||!count(inv.ambiguous))throw Error('原生宏包归属记录无效。');
 const names=new Set(),indices=new Set();
 for(const p of inv.packages){
  if(!p||typeof p.name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(p.name)||names.has(p.name)||!Number.isSafeInteger(p.revision)||p.revision<0||p.revision>999999999||!Array.isArray(p.files)||!p.files.length||p.files.length>n)throw Error('原生宏包修订记录无效。');
  names.add(p.name);
  for(const i of p.files){if(!Number.isSafeInteger(i)||i<0||i>=r.entries.length||r.entries[i].kind!=='texlive'||indices.has(i))throw Error('原生宏包文件关联无效。');indices.add(i);}
 }
 if(indices.size+inv.unmapped+inv.ambiguous!==n)throw Error('原生宏包归属数量不一致。');
 if(inv.status==='available'?(typeof inv.tlpdbSha256!=='string'||!(/^[a-f0-9]{64}$/).test(inv.tlpdbSha256)):(inv.tlpdbSha256!==null||inv.packages.length||inv.ambiguous||inv.unmapped!==n))throw Error('原生安装数据库指纹无效。');
 if(info.packages!==inv.packages.length||info.packageStatus!==inv.status||info.tlpdbSha256!==inv.tlpdbSha256)throw Error('原生宏包清单与结果不一致。');
 if(inv.missingCandidates!==undefined){
  const lookup=new Set(r.missing.filter(x=>!x.includes('/')));
  if(inv.status!=='available'||!Array.isArray(inv.missingCandidates)||inv.missingCandidates.length!==lookup.size)throw Error('原生缺失宏包候选清单无效。');
  const seen=new Set();
  for(const row of inv.missingCandidates){
   if(!row||!lookup.has(row.file)||seen.has(row.file)||typeof row.truncated!=='boolean'||!Array.isArray(row.packages)||row.packages.length>8||(row.truncated&&row.packages.length!==8))throw Error('原生缺失宏包候选记录无效。');
   seen.add(row.file);
   const pkgs=new Set();
   for(const pkg of row.packages){
    if(!pkg||typeof pkg.name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(pkg.name)||pkgs.has(pkg.name)||!Number.isSafeInteger(pkg.revision)||pkg.revision<0||pkg.revision>999999999)throw Error('原生缺失宏包修订记录无效。');
    pkgs.add(pkg.name);
   }
  }
 }
 return inv;
}
export function validateDependencyReport(bytes,info){
 if(!bytes||!info||typeof info!=='object'||bytes.length>MiB)throw Error('原生依赖记录缺少清单或数据。');
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('原生依赖记录 JSON 无效。')}
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=2*MiB;
 if(!r||r.schema!==1||!['present','unavailable'].includes(r.recorder)||!Array.isArray(r.entries)||r.entries.length>1024||!count(r.externalInputs)||!count(r.omitted)||!Array.isArray(r.missing)||r.missing.length>64)throw Error('原生依赖记录格式无效。');
 const seen=new Set();
 for(const item of r.entries){
  if(!item||Object.keys(item).length!==2||!['project','generated','texlive'].includes(item.kind)||!dependencyPath(item.path))throw Error('原生依赖记录路径无效。');
  const key=item.kind+'\n'+item.path;if(seen.has(key))throw Error('原生依赖记录重复。');seen.add(key);
 }
 if(r.missing.some(x=>!dependencyPath(x))||new Set(r.missing).size!==r.missing.length)throw Error('原生缺失文件记录无效。');
 if(r.recorder==='unavailable'&&(r.entries.length||r.externalInputs||r.omitted))throw Error('原生依赖记录状态矛盾。');
 if(info.entries!==r.entries.length||info.recorder!==r.recorder||info.externalInputs!==r.externalInputs||info.omitted!==r.omitted||info.missing!==r.missing.length)throw Error('原生依赖记录与清单不一致。');
 validatePackageInventory(r,info);
 if(r.fontDiagnostics!==undefined){
  const d=r.fontDiagnostics,counts=['missingGlyphs','fontErrors','substitutions'];
  if(!d||!['present','unavailable'].includes(d.status)||counts.some(k=>!Number.isSafeInteger(d[k])||d[k]<0||d[k]>16*MiB)||!Array.isArray(d.codepoints)||d.codepoints.length>64||d.codepoints.length>d.missingGlyphs||!Array.isArray(d.fontNames)||d.fontNames.length>32||d.fontNames.length>d.fontErrors)throw Error('原生字体诊断格式无效。');
  const validPoint=x=>{if(typeof x!=='string'||!/^U\+[0-9A-F]{4,6}$/.test(x))return false;const n=parseInt(x.slice(2),16);return n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)&&n!==0xfffd&&x==='U+'+n.toString(16).toUpperCase().padStart(4,'0')};
  if(d.codepoints.some(x=>!validPoint(x))||new Set(d.codepoints).size!==d.codepoints.length||d.fontNames.some(x=>typeof x!=='string'||!x||x!==x.trim()||encoder.encode(x).length>160||!/^[\p{L}\p{N} ._+()\-]+$/u.test(x)||x==='.'||x==='..')||new Set(d.fontNames).size!==d.fontNames.length||d.status==='unavailable'&&(counts.some(k=>d[k]!==0)||d.codepoints.length||d.fontNames.length))throw Error('原生字体诊断内容无效。');
 }
 return r;
}
export function validateNativeTiming(t){
 if(t===undefined)return null;
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000;
 const kinds={graphics:12,latexmk:4,glossary:3};
 if(!t||t.schema!==1||!['elapsedMs','prepareMs','buildMs','reviewMs'].every(k=>count(t[k]))||t.elapsedMs!==t.prepareMs+t.buildMs+t.reviewMs||!t.commands||Object.keys(t.commands).length!==3)throw Error('原生编译耗时报告无效。');
 let sum=0;
 for(const [key,max] of Object.entries(kinds)){
  const row=t.commands[key];
  if(!row||!Number.isSafeInteger(row.runs)||row.runs<0||row.runs>max||!count(row.ms)||(!row.runs&&row.ms))throw Error('原生编译工具耗时无效。');
  sum+=row.ms;
 }
 if(sum>t.buildMs)throw Error('原生编译工具耗时超过构建阶段。');
 return t;
}
function validateGraphicsEvidence(rows,expected,success){
 if(rows===undefined&&expected.graphics===undefined)return null;
 if(!Array.isArray(rows)||rows.length>12||!nativeMainPath(expected.main))throw Error('原生绘图结果记录无效。');
 const prefix=expected.main.slice(0,expected.main.lastIndexOf('/')+1),seen=new Set();
 const sources=expected.graphics===undefined?null:nativeGraphicsSources(expected.graphics,expected.main);
 const planned=sources?.map(source=>{
  const {tool}=nativeGraphicRow(source),stem=source.split('.')[0];
  return {tool,output:prefix+stem+(tool==='metapost'?'-1.mps':'.pdf')};
 });
 if(planned&&(rows.length>planned.length||success&&rows.length!==planned.length))throw Error('原生绘图结果数量与构建配置不一致。');
 return rows.map((row,i)=>{
  if(!row||Object.keys(row).sort().join(',')!=='output,tool'||!['metapost','asymptote','svg-pdf','eps-pdf'].includes(row.tool)||typeof row.output!=='string'||!row.output.startsWith(prefix))throw Error('原生绘图结果记录无效。');
  const name=row.output.slice(prefix.length),suffix=row.tool==='metapost'?'-1.mps':'.pdf';
  if(!name.endsWith(suffix))throw Error('原生绘图产物类型不一致。');
  const stem=name.slice(0,-suffix.length),key=name.toLowerCase();
  if(/[^A-Za-z0-9_-]/.test(stem)||!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,79}$/.test(stem)||seen.has(key)||stem.toLowerCase()===expected.main.split('/').at(-1).slice(0,-4).toLowerCase())throw Error('原生绘图产物路径或重名无效。');
  seen.add(key);
  if(planned&&(row.tool!==planned[i].tool||row.output!==planned[i].output))throw Error('原生绘图结果与构建配置或顺序不一致。');
  return {tool:row.tool,output:row.output};
 });
}
export function validateAutomaticPublication(r,hasPdf){
 if(r===undefined)return null;
 if(!hasPdf||!r||r.schema!==1||r.scope!=='automatic-pdf-preflight'||typeof r.pdfSha256!=='string'||r.pdfSha256.length!==64||!/^[a-f0-9]{64}$/.test(r.pdfSha256))throw Error('原生自动 PDF 预检身份无效。');
 const base={schema:1,scope:r.scope,pdfSha256:r.pdfSha256};
 if(r.status==='unavailable'){
  if(Object.keys(r).length!==5||!['timeout','tool-unavailable','invalid-output'].includes(r.reason))throw Error('原生自动 PDF 预检失败状态无效。');
  return {...base,status:r.status,reason:r.reason};
 }
 const count=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(r.status!=='checked'||Object.keys(r).length!==9||!count(r.pages,1,10000)||!count(r.fontRecords,0,4096)||!count(r.embeddedFonts,0,r.fontRecords)||!count(r.fontsWithoutExplicitUnicodeMap,0,r.fontRecords)||r.embeddingPassed!==(r.fontRecords>0&&r.embeddedFonts===r.fontRecords))throw Error('原生自动 PDF 预检计数或状态无效。');
 return {...base,status:r.status,pages:r.pages,fontRecords:r.fontRecords,embeddedFonts:r.embeddedFonts,fontsWithoutExplicitUnicodeMap:r.fontsWithoutExplicitUnicodeMap,embeddingPassed:r.embeddingPassed};
}
export function validateNativeResult(entries,expected){
 const files=new Map(entries),metadata=files.get('result.json');
 if(files.size!==entries.length||!metadata)throw Error('原生结果缺少清单或存在重名。');
 for(const [name,bytes] of entries)if(!limits.has(name)||!(bytes instanceof Uint8Array)||bytes.length>limits.get(name))throw Error('原生结果文件无效：'+name);
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(metadata))}catch{throw Error('原生结果清单无效。')}
 if(!r||r.schema!==2||!/^([a-f0-9]{64})$/.test(r.projectSha256||'')||!engines.has(r.engine)||typeof r.main!=='string'||!['compiled','review','failed','timeout'].includes(r.status)||!Number.isSafeInteger(r.exitCode)||!Number.isSafeInteger(r.pdfBytes)||r.pdfBytes<0)throw Error('原生结果协议不兼容，需要 schema 2。');
 if(r.projectSha256!==expected.projectSha256||r.engine!==expected.engine||r.main!==expected.main)throw Error('原生结果与当前工程内容、主文件或引擎不一致；请重新编译当前工程。');
 if(!r.versions||!['pdflatex','xelatex','lualatex'].every(x=>typeof r.versions[x]==='string'&&/\bTeX Live 2026\b/.test(r.versions[x])))throw Error('原生结果未声明完整的 TeX Live 2026 引擎版本。');
 const pdf=files.get('main.pdf'),success=['compiled','review'].includes(r.status);
 const graphicsPrebuild=validateGraphicsEvidence(r.graphicsPrebuild,expected,success);
 if(r.fileReadPolicy!==undefined||r.fileWritePolicy!==undefined){if(r.fileReadPolicy!==(r.engine==='lualatex'?'r':'p')||r.fileWritePolicy!=='p')throw Error('原生文件访问策略与引擎不一致。');}
 if(expected.minted===true&&r.mintedEnabled!==true||expected.minted===false&&r.mintedEnabled===true||r.mintedVerified===true&&r.mintedEnabled!==true||r.mintedEnabled===true&&typeof r.mintedVerified!=='boolean')throw Error('原生 Minted 结果与构建配置不一致。');
 if(r.mintedEnabled===true&&r.status==='compiled'&&(r.mintedVerified!==true||typeof r.versions.latexminted!=='string'||!r.versions.latexminted.trim()))throw Error('原生 Minted 成功结果缺少实编证据。');
 const indexKnown=r.indexMode!==undefined||r.xindyVerified!==undefined;
 if(indexKnown||expected.index!==undefined){
  if(!NATIVE_INDEX_MODES.includes(r.indexMode)||typeof r.xindyVerified!=='boolean'||expected.index!==undefined&&expected.index!==r.indexMode||
     r.indexMode==='makeindex'&&r.xindyVerified||r.status==='compiled'&&r.indexMode!=='makeindex'&&!r.xindyVerified)
   throw Error('原生索引结果与构建配置或实编证据不一致。');
 }
 const glossaryKnown=['glossariesEnabled','glossariesVerified','glossaryRuns'].some(k=>r[k]!==undefined);
 if(glossaryKnown||expected.glossaries!==undefined){
  if(typeof r.glossariesEnabled!=='boolean'||typeof r.glossariesVerified!=='boolean'||!Number.isSafeInteger(r.glossaryRuns)||r.glossaryRuns<0||r.glossaryRuns>3||
     expected.glossaries!==undefined&&r.glossariesEnabled!==expected.glossaries||
     !r.glossariesEnabled&&(r.glossariesVerified||r.glossaryRuns!==0)||r.glossariesVerified&&r.glossaryRuns===0||
     r.status==='compiled'&&r.glossariesEnabled&&!r.glossariesVerified)
   throw Error('原生术语表结果与构建配置或实编证据不一致。');
 }
 if(success){
  if(r.engine==='latex-dvips'&&(r.classicPipelineVerified!==true||!['latex','dvips'].every(x=>typeof r.versions[x]==='string'&&/\bTeX Live 2026\b/.test(r.versions[x]))||typeof r.versions.gs!=='string'||!r.versions.gs.trim()))throw Error('传统 DVI/PostScript 构建链缺少实编证据。');
  if(r.exitCode!==0||!pdf||r.pdfBytes!==pdf.length||pdf.length<100||String.fromCharCode(...pdf.subarray(0,5))!=='%PDF-'||!/%%EOF\s*$/.test(String.fromCharCode(...pdf.subarray(-2048))))throw Error('原生 PDF 长度或结构无效。');
 }else if(pdf||r.pdfBytes!==0||r.status==='timeout'&&r.exitCode!==-1)throw Error('失败结果不应包含 PDF。');
 const sync=files.get('main.synctex.gz');if(sync&&(!success||sync[0]!==31||sync[1]!==139))throw Error('原生 SyncTeX 格式无效。');
 const auxiliary=files.get('auxiliary.zip'),info=r.auxiliaryRecord;
 if(info!==undefined&&(!info||!Number.isSafeInteger(info.files)||info.files<0||info.files>256||!Number.isSafeInteger(info.bytes)||info.bytes<0||info.bytes>8*MiB||!Number.isSafeInteger(info.omitted)||info.omitted<0||Boolean(info.files)!==Boolean(auxiliary)))throw Error('原生辅助文件记录无效。');
 if(auxiliary&&(!success||!info))throw Error('原生辅助文件与结果状态不一致。');
 const dependencyBytes=files.get('dependencies.json');
 const dependencies=dependencyBytes||r.dependencyRecord!==undefined?validateDependencyReport(dependencyBytes,r.dependencyRecord):null;
 if(expected.tlpdbSha256!==undefined&&(dependencies?.packageInventory?.status!=='available'||dependencies.packageInventory.tlpdbSha256!==nativeEnvironmentLock(expected.tlpdbSha256)))throw Error('原生结果的 TeX Live 环境与锁定指纹不一致。');
 if(r.status==='compiled'&&dependencies?.fontDiagnostics&&['missingGlyphs','fontErrors','substitutions'].some(k=>dependencies.fontDiagnostics[k]>0))throw Error('原生字体诊断与成功状态矛盾。');
 const timing=validateNativeTiming(r.timing);
 const publicationPreflight=validateAutomaticPublication(r.publicationPreflight,!!pdf);
 const text=name=>new TextDecoder().decode(files.get(name)||new Uint8Array());
 return {status:r.status,exitCode:r.exitCode,timing,publicationPreflight,classicPipelineVerified:r.classicPipelineVerified===true,fileReadPolicy:r.fileReadPolicy??null,mintedEnabled:r.mintedEnabled===true,mintedVerified:r.mintedVerified===true,indexMode:r.indexMode??null,xindyVerified:r.xindyVerified===true,glossariesEnabled:r.glossariesEnabled===true,glossariesVerified:r.glossariesVerified===true,glossaryRuns:r.glossaryRuns??null,graphicsPrebuild,pdf:pdf||null,log:text('main.log'),buildLog:text('build.log'),hasSync:!!sync,sync:sync||null,auxiliary:auxiliary||null,auxiliaryInfo:info||null,dependencies};
}
export async function readNativeResult(bytes,expected){
 const archive=inspectArchive(bytes,{maxArchive:124*MiB,maxBytes:122*MiB+65536,maxFiles:7,pathOf:name=>{
  if(!limits.has(name))throw Error('原生结果含非预期文件：'+name);return name;
 }});
 for(const e of archive)if(e.size>limits.get(e.name))throw Error('原生结果文件超限：'+e.name);
 const result=validateNativeResult(await extractArchive(archive),expected);
 if(result.publicationPreflight)await matchNativePublicationAudit(result.publicationPreflight,result.pdf);
 if(result.auxiliary){
  const nested=inspectArchive(result.auxiliary,{maxArchive:9*MiB,maxBytes:8*MiB,maxFiles:256,pathOf:name=>{
   if(!name||name.startsWith('/')||name.normalize('NFC')!==name||/[\x00-\x1f\x7f\\:*?"<>|]/.test(name)||encoder.encode(name).length>512||name.split('/').length>20||name.split('/').some(p=>!p||p==='.'||p==='..'||/[. ]$/.test(p)||encoder.encode(p).length>240)||!/\.(?:aux|toc|lof|lot|out|bbl|bcf|idx|ind|ilg|blg|fls|fdb_latexmk|glo|gls|glg|acn|acr|alg|ist|xdy|run\.xml)$/i.test(name))throw Error('不支持的原生辅助文件路径。');
   return name;
  }});
  if(nested.length!==result.auxiliaryInfo.files||nested.some(e=>e.size>2*MiB)||nested.reduce((sum,e)=>sum+e.size,0)!==result.auxiliaryInfo.bytes)throw Error('辅助文件记录与归档不一致。');
  await extractArchive(nested); // verify CRC without executing or importing any generated state
 }
 return result;
}


// Only a local staged workbench can contact the trusted-local bridge. The public
// Pages site never discovers a local service or forwards source/token cross-origin.
export function nativeLocalOrigin(origin){
 return typeof origin==='string'&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin)&&Number(origin.split(':').at(-1))<=65535?origin:null;
}
export async function probeNativeLocal(origin,fetcher,signal){
 if(!nativeLocalOrigin(origin))return false;
 try{
  const r=await fetcher(origin+'/rhmath-native/health',{cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))return false;
  const text=await r.text();if(text.length>1024)return false;
  const value=JSON.parse(text);
  return value.protocol===1&&value.mode==='trusted-local'&&value.release==='2026'&&value.cancel===true&&value.liveLog===true;
 }catch{return false}
}
export async function compileNativeLocal(origin,fetcher,token,archive,expected,signal,jobId,identity=null){
 if(identity!==null&&!validNativeCacheIdentity(identity))throw Error('原生缓存实例无效。');
 if(!nativeLocalOrigin(origin)||!(/^[A-Za-z0-9_-]{32,128}$/).test(token))throw Error('需要本机编译桥接及启动时生成的访问令牌。');
 if(!/^[a-f0-9]{32}$/.test(jobId||''))throw Error('原生任务编号无效。');
 if(!(archive instanceof Uint8Array)||archive.length>22*MiB||archive.length<22)throw Error('原生工程 ZIP 超限。');
 if(!engines.has(expected.engine)||!nativeMainPath(expected.main))throw Error('原生编译参数无效。');
 const response=await fetcher(origin+'/rhmath-native/compile',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal,
  headers:{'Content-Type':'application/zip','Authorization':'Bearer '+token,'X-RHMath-Engine':expected.engine,'X-RHMath-Main':expected.main,'X-RHMath-Job':jobId,...(identity?{'X-RHMath-Cache-Instance':identity.instance}:{})},body:archive});
 if(response.status===410){const error=Error('原生任务已取消，服务端已确认容器清理。');error.nativeCancelled=true;throw error}
 if(!response.ok)throw Error('本机编译服务 HTTP '+response.status+(response.status===409?'：已有任务正在编译，请等待该任务结束。':response.status===403?'：请核对本机访问令牌。':'：请检查本机服务终端及原生容器配置。'));
 const declared=response.headers.get('Content-Length')||'';
 if(!/^application\/zip(?:;|$)/i.test(response.headers.get('Content-Type')||'')||!/^[0-9]{1,9}$/.test(declared)||Number(declared)<22||Number(declared)>124*MiB||!response.body)throw Error('原生结果响应格式或长度无效。');
 const result=new Uint8Array(Number(declared)),reader=response.body.getReader();let offset=0;
 try{
  for(;;){const part=await reader.read();if(part.done)break;if(offset+part.value.byteLength>result.length){await reader.cancel();throw Error('原生结果响应超出声明长度。')}result.set(part.value,offset);offset+=part.value.byteLength}
 }finally{reader.releaseLock()}
 if(offset!==result.length)throw Error('原生结果响应长度不一致。');
 return result;
}

export async function cancelNativeLocal(origin,fetcher,token,jobId,signal){
 if(!nativeLocalOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!/^[a-f0-9]{32}$/.test(jobId))throw Error('无效本机取消请求。');
 const r=await fetcher(origin+'/rhmath-native/cancel',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal,headers:{'Authorization':'Bearer '+token,'X-RHMath-Job':jobId}});
 if(r.status===202)return true;
 if(r.status===404)return false;
 throw Error('本机取消请求失败 HTTP '+r.status);
}

export async function nativeLocalStatus(origin,fetcher,token,jobId,signal){
 if(!nativeLocalOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!/^[a-f0-9]{32}$/.test(jobId))throw Error('无效本机状态请求。');
 const r=await fetcher(origin+'/rhmath-native/status',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal,headers:{'Authorization':'Bearer '+token,'X-RHMath-Job':jobId}});
 if(r.status===404)return null;
 if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))throw Error('原生状态读取失败。');
 const size=r.headers.get('Content-Length')||'';
 if(!/^[0-9]{1,6}$/.test(size)||Number(size)>240000)throw Error('原生状态响应超限。');
 const data=await r.json();
 if(!data||!['receiving','creating','running','cleaning','cancelling'].includes(data.phase)||!Number.isSafeInteger(data.receivedBytes)||data.receivedBytes<0||typeof data.truncated!=='boolean'||typeof data.log!=='string'||data.log.length>32768)throw Error('原生状态响应无效。');
 return data;
}


// Exact successful-result reuse only: no cross-edit AUX, no external imports.
// Bind to local origin and ephemeral session token digest, never persist it.
export const NATIVE_CACHE_LIMIT=24*MiB;
function validNativeCacheIdentity(x){
 return !!x&&x.schema===1&&typeof x.instance==='string'&&/^[a-f0-9]{32}$/.test(x.instance)&&typeof x.imageId==='string'&&/^sha256:[a-f0-9]{64}$/.test(x.imageId);
}
export async function nativeCacheIdentity(origin,fetcher,token,signal){
 if(!nativeLocalOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token))return null;
 try{
  const r=await fetcher(origin+'/rhmath-native/cache-identity',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal,headers:{Authorization:'Bearer '+token}});
  const length=r.headers.get('Content-Length')||'';
  if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!/^[0-9]{1,3}$/.test(length)||Number(length)>512)return null;
  const text=await r.text();if(encoder.encode(text).length!==Number(length))return null;
  const x=JSON.parse(text);return validNativeCacheIdentity(x)?{schema:1,instance:x.instance,imageId:x.imageId}:null;
 }catch{return null}
}
export async function nativeCacheScope(origin,token,identity,hash=digest){
 if(!nativeLocalOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!validNativeCacheIdentity(identity))throw Error('无效原生缓存会话或镜像。');
 return hash(encoder.encode('RHMath-native-cache-v2\n'+origin+'\n'+token+'\n'+identity.instance+'\n'+identity.imageId));
}
export function createNativeCache(limit=NATIVE_CACHE_LIMIT){
 let record=null;
 function clear(){record=null}
 function store(scope,expected,bytes,result,quality){
  clear();
  if(!/^[a-f0-9]{64}$/.test(scope||'')||!expected||!(/^[a-f0-9]{64}$/).test(expected.projectSha256)||!engines.has(expected.engine)||
     !(bytes instanceof Uint8Array)||bytes.byteLength<22||bytes.byteLength>limit||result?.status!=='compiled'||!result.pdf||
     !quality?.reusable||quality.warnings?.length!==0)return false;
  record={scope,main:expected.main,engine:expected.engine,projectSha256:expected.projectSha256,bytes:bytes.slice()};
  return true;
 }
 function lookup(scope,expected,force=false){
  if(force||!record||record.scope!==scope||!expected||record.main!==expected.main||record.engine!==expected.engine||record.projectSha256!==expected.projectSha256)return null;
  return record.bytes.slice();
 }
 return {clear,store,lookup};
}


export const NATIVE_MANIFEST='rhmath-native-build.json';
export const NATIVE_INDEX_MODES=['makeindex','xindy-english','xindy-german-duden'];
const graphicSource=/^[A-Za-z0-9_][A-Za-z0-9_-]{0,79}\.(mp|asy|svg|eps)$/;
const graphicTools=new Map([['mp','metapost'],['asy','asymptote'],['svg','svg-pdf'],['eps','eps-pdf']]);
export function nativeGraphicRow(source){
 if(typeof source!=='string'||!graphicSource.test(source))throw Error('绘图源须为主文件所在目录的 .mp/.asy/.svg/.eps 文件名。');
 return {source,tool:graphicTools.get(source.split('.').at(-1))};
}
export function nativeMintedReserved(name){return name.toLowerCase().split('/').some(p=>p==='.latexminted_config'||p.startsWith('_minted')||p.endsWith('.minted'))}
export function nativeEnvironmentLock(value){
 if(value===undefined)return undefined;
 if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('环境锁定需要 64 位小写 SHA-256。');
 return value;
}
export function nativeBuildConfig(index,graphics,paths,main,glossaries=false,minted=false,tlpdbSha256=undefined){
 nativeEnvironmentLock(tlpdbSha256);
 if(typeof glossaries!=='boolean'||typeof minted!=='boolean'||!NATIVE_INDEX_MODES.includes(index)||!Array.isArray(graphics)||graphics.length>12)throw Error('原生构建配置不合法。');
 if(!nativeMainPath(main))throw Error('原生构建主文件路径无效。');
 const prefix=main.includes('/')?main.slice(0,main.lastIndexOf('/')+1):'';
 const mainStem=main.split('/').at(-1).slice(0,-4).toLowerCase();
 if(prefix&&index!=='makeindex')throw Error('Xindy 模式仍要求根目录主文件。');
 const known=new Set(paths),lower=new Set(paths.map(x=>x.toLowerCase())),stems=new Set();
 const rows=graphics.map(row=>{
  if(!row||Object.keys(row).sort().join(',')!=='source,tool'||typeof row.source!=='string'||!graphicSource.test(row.source)||!known.has(prefix+row.source))throw Error('绘图源文件不存在或不合法。');
  const [stem]=row.source.split('.'),{tool}=nativeGraphicRow(row.source);
  if(!tool||row.tool!==tool||stems.has(stem.toLowerCase())||stem.toLowerCase()===mainStem)throw Error('绘图工具或文件名冲突：'+row.source);
  if(tool==='metapost'&&['mpost.mp','plain.mp'].some(name=>{
   const target=(prefix+name).toLowerCase();
   return lower.has(target)||paths.some(p=>p.toLowerCase().startsWith(target+'/'));
  }))throw Error('请移除主文件目录内保留的 MetaPost 预加载文件 mpost.mp、plain.mp。');
  stems.add(stem.toLowerCase());
  const output=tool==='metapost'?stem+'-1.mps':stem+'.pdf';
  const target=(prefix+output).toLowerCase();
  if(lower.has(target)||paths.some(p=>p.toLowerCase().startsWith(target+'/')))throw Error('请先移除已有生成图：'+prefix+output);
  return {tool,source:row.source};
 });
 if(index!=='makeindex'&&paths.some(x=>/\.(idx|ind|ilg)$/i.test(x)))throw Error('Xindy 模式要求先移除旧索引产物。');
 if(glossaries&&paths.some(x=>/\.(glo|gls|glg|acn|acr|alg|ist|xdy)$/i.test(x)))throw Error('术语表模式要求先移除旧术语表及生成样式。');
 if(minted&&paths.some(nativeMintedReserved))throw Error('Minted 模式要求先移除旧缓存和配置文件。');
 return {schema:1,index,graphics:rows,...(glossaries?{glossaries:true}:{}),...(minted?{minted:true}:{}),...(tlpdbSha256!==undefined?{tlpdbSha256}:{})};
}
// Both editor snapshots and ZIP preflight use the same manifest checks.
export function nativeManifestConfig(data,paths,main,engine){
 let spec={schema:1};
 if(data!==undefined){
  if(!(data instanceof Uint8Array)||data.length>16384)throw Error('原生构建清单超过 16 KiB 或格式无效。');
  try{spec=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))}catch{throw Error('原生构建清单 JSON 无效。')}
  if(!spec||spec.schema!==1||Object.keys(spec).some(k=>!['schema','graphics','index','glossaries','minted','tlpdbSha256'].includes(k)))throw Error('原生构建清单无效。');
 }
 const config=nativeBuildConfig(Object.hasOwn(spec,'index')?spec.index:'makeindex',Object.hasOwn(spec,'graphics')?spec.graphics:[],paths,main,Object.hasOwn(spec,'glossaries')?spec.glossaries:false,Object.hasOwn(spec,'minted')?spec.minted:false,spec.tlpdbSha256);
 if(config.minted&&engine==='latex-dvips')throw Error('原生 Minted 不支持传统 DVI 编译。');
 return {index:config.index,graphics:nativeGraphicsSources(config.graphics.map(row=>row.source),main),glossaries:config.glossaries===true,minted:config.minted===true,tlpdbSha256:config.tlpdbSha256};
}
export function nativeDependencySummary(paths){
 const categories={packages:[],bibliography:[],fonts:[],graphics:[],invalid:[]};
 for(const path of paths){
  if(graphicSource.test(path))categories.graphics.push(path);
  if(!path.startsWith('texmf/')&&path!=='texmf')continue;
  try{nativeTdsFile(path);
   if(path.startsWith('texmf/tex/'))categories.packages.push(path);
   else if(path.startsWith('texmf/bibtex/'))categories.bibliography.push(path);
   else categories.fonts.push(path);
  }catch{categories.invalid.push(path)}
 }
 for(const list of Object.values(categories))list.sort();
 return categories;
}


// Private operator gateway, same-origin HTTPS only. Never accept project-supplied URLs.
export function privateNativeOrigin(origin){
 return typeof origin==='string'&&/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin)?origin:null;
}
export const PRIVATE_CHUNK_LIMIT=1024*1024;
export async function probePrivateChunks(origin,fetcher,signal){
 if(!privateNativeOrigin(origin))return false;
 try{
  const r=await fetcher(origin+'/rhmath-private-native/health',{cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))return false;
  const t=await r.text();if(t.length>1024)return false;
  const x=JSON.parse(t);
  return x.protocol===1&&x.mode==='private-operator'&&x.release==='2026'&&x.chunkUpload===1&&x.chunkLimit===PRIVATE_CHUNK_LIMIT&&x.archiveLimit===22*MiB;
 }catch{return false}
}
export async function privateUploadMetadata(archive,hash=digest){
 if(!(archive instanceof Uint8Array)||archive.length<22||archive.length>22*MiB)throw Error('分块 ZIP 容量无效。');
 return {size:archive.length,sha256:await hash(archive)};
}
export async function privateUploadRequest(origin,fetcher,token,jobId,action,signal,meta,expected,part=null,identity=null){
 if(!privateNativeOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!/^[a-f0-9]{32}$/.test(jobId)||
    !['upload-start','upload-status','upload-chunk','upload-commit','upload-abort'].includes(action)||
    !meta||!Number.isSafeInteger(meta.size)||meta.size<22||meta.size>22*MiB||!/^[a-f0-9]{64}$/.test(meta.sha256))throw Error('分块请求参数无效。');
 const headers={'Authorization':'Bearer '+token,'X-RHMath-Job':jobId};
 if(action==='upload-start'){
  if(!engines.has(expected?.engine)||!nativeMainPath(expected?.main))throw Error('分块编译参数无效。');
  Object.assign(headers,{'X-RHMath-Engine':expected.engine,'X-RHMath-Main':expected.main,'X-RHMath-Upload-Size':String(meta.size),'X-RHMath-Upload-Sha256':meta.sha256});
  if(identity!==null){if(!validNativeCacheIdentity(identity))throw Error('私有原生缓存身份无效。');headers['X-RHMath-Cache-Instance']=identity.instance;}
 }
 if(action==='upload-commit')headers['X-RHMath-Upload-Sha256']=meta.sha256;
 if(action==='upload-chunk'){
  if(!part||!(part.bytes instanceof Uint8Array)||!Number.isSafeInteger(part.offset)||part.offset<0||part.bytes.length<1||part.bytes.length>PRIVATE_CHUNK_LIMIT||part.offset+part.bytes.length>meta.size||!/^[a-f0-9]{64}$/.test(part.sha256))throw Error('分块数据无效。');
  Object.assign(headers,{'Content-Type':'application/octet-stream','X-RHMath-Offset':String(part.offset),'X-RHMath-Chunk-Sha256':part.sha256});
 }
 let r;
 try{r=await fetcher(origin+'/rhmath-private-native/'+action,{method:'POST',headers,body:action==='upload-chunk'?part.bytes:undefined,cache:'no-store',credentials:'omit',redirect:'error',signal})}
 catch(e){throw new PrivateNativeTransportError('分块网络连接中断。',e)}
 if(!r.ok)throw new PrivateNativeHttpError(r.status,'分块服务 HTTP '+r.status);
 const length=r.headers.get('Content-Length')||'';
 if(!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!/^[0-9]{1,4}$/.test(length)||Number(length)>1024)throw Error('分块响应格式无效。');
 let x;try{x=await r.json()}catch(e){if(e?.name==='SyntaxError')throw Error('分块响应 JSON 无效。');throw new PrivateNativeTransportError('分块响应中断。',e)}
 if(action==='upload-commit'){
  if(r.status!==202||x?.status!=='accepted'||x.job!==jobId)throw Error('分块提交确认无效。');
 }else if(action==='upload-abort'){
  if(r.status!==200||x?.status!=='aborted'||x.job!==jobId)throw Error('分块放弃确认无效。');
 }else if(![200,201].includes(r.status)||x?.status!=='uploading'||x.job!==jobId||x.size!==meta.size||x.sha256!==meta.sha256||x.chunkLimit!==PRIVATE_CHUNK_LIMIT||!Number.isSafeInteger(x.offset)||x.offset<0||x.offset>meta.size)throw Error('分块状态或归档身份不一致。');
 return x;
}
// Start, chunk and commit are replay-safe only with the same task and bytes.
// Resume never starts a new staging session automatically.
export async function sendPrivateChunks(request,archive,meta,signal,{resume=false,onProgress=()=>{},onRetry=()=>{},hash=digest,delay=privateRetryDelay,timeoutSignal=ms=>AbortSignal.timeout(ms)}={}){
 const actual=await privateUploadMetadata(archive,hash);
 if(actual.size!==meta.size||actual.sha256!==meta.sha256)throw Error('所选 ZIP 与原上传归档不完全一致。');
 async function call(action,part=null){
  const backoff=[500,1000,2000,4000];
  for(let attempt=0;;attempt++){
   signal.throwIfAborted();
   try{const x=await request(action,AbortSignal.any([signal,timeoutSignal(35000)]),part);signal.throwIfAborted();return x}
   catch(e){signal.throwIfAborted();if(attempt>=backoff.length||!retryablePrivateNative(e))throw e;onRetry(action,attempt+1);await delay(backoff[attempt],signal)}
  }
 }
 let state=await call(resume?'upload-status':'upload-start'),offset=state.offset;
 onProgress(offset,meta.size);
 while(offset<meta.size){
  const bytes=archive.subarray(offset,Math.min(meta.size,offset+PRIVATE_CHUNK_LIMIT));
  const end=offset+bytes.length,sha256=await hash(bytes);
  state=await call('upload-chunk',{offset,bytes,sha256});
  if(state.offset!==end)throw Error('服务器分块确认偏移不一致。');
  offset=end;onProgress(offset,meta.size);
 }
 await call('upload-commit');
}
export async function probePrivateNative(origin,fetcher,signal,requireReadySync=false){
 if(!privateNativeOrigin(origin))return false;
 try{
  const r=await fetcher(origin+'/rhmath-private-native/health',{cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))return false;
  const t=await r.text();if(t.length>1024)return false;
  const x=JSON.parse(t);return x.protocol===1&&x.mode==='private-operator'&&x.release==='2026'&&(!requireReadySync||x.readySyncQuery===1);
 }catch{return false}
}
export async function privateNativeCacheIdentity(origin,fetcher,token,signal){
 if(!privateNativeOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token))return null;
 try{
  const r=await fetcher(origin+'/rhmath-private-native/cache-identity',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal,headers:{Authorization:'Bearer '+token}});
  const length=r.headers.get('Content-Length')||'';
  if(!r.ok||!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!/^[0-9]{1,3}$/.test(length)||Number(length)>512)return null;
  const text=await r.text();if(encoder.encode(text).length!==Number(length))return null;
  const x=JSON.parse(text);return validNativeCacheIdentity(x)?{schema:1,instance:x.instance,imageId:x.imageId}:null;
 }catch{return null}
}
export async function privateNativeCacheScope(origin,token,identity,hash=digest){
 if(!privateNativeOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!validNativeCacheIdentity(identity))throw Error('无效私有原生缓存身份。');
 return hash(encoder.encode('RHMath-private-native-cache-v1\n'+origin+'\n'+token+'\n'+identity.instance+'\n'+identity.imageId));
}

export class PrivateNativeHttpError extends Error{
 constructor(status,message,jobMissing=false){super(message);this.name='PrivateNativeHttpError';this.status=status;this.jobMissing=jobMissing}
}
export class PrivateNativeTransportError extends Error{
 constructor(message,cause){super(message,{cause});this.name='PrivateNativeTransportError'}
}
export class PrivateNativeAmbiguousSubmitError extends Error{}
function retryablePrivateNative(error){
 return error instanceof PrivateNativeTransportError||error instanceof PrivateNativeHttpError&&[408,429,500,502,503,504].includes(error.status);
}
// A bounded delay tied to the enclosing job deadline. No new upload on retry.
function privateRetryDelay(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return}
  const abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(signal.reason)};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
}
export async function retryPrivateNative(request,action,signal,{recoverSubmit=false,onRetry=()=>{},delay=privateRetryDelay,timeoutSignal=ms=>AbortSignal.timeout(ms)}={}){
 if(!['status','result','cancel','release'].includes(action)||recoverSubmit&&action!=='status')throw Error('只允许恢复同一任务的非上传请求。');
 const backoff=[500,1000,2000,4000];
 for(let attempt=0;;attempt++){
  signal.throwIfAborted();
  try{
   const data=await request(action,AbortSignal.any([signal,timeoutSignal(action==='result'?90000:10000)]));
   signal.throwIfAborted();return data;
  }catch(e){
   signal.throwIfAborted();
   const missing=e instanceof PrivateNativeHttpError&&e.status===404;
   // Lost release acknowledgement is safe: the exact job no longer exists.
   if(action==='release'&&missing&&e.jobMissing)return {status:'already-absent'};
   if(attempt>=backoff.length||!(retryablePrivateNative(e)||recoverSubmit&&missing))throw e;
   onRetry(action,attempt+1,e);
   await delay(backoff[attempt],signal);
  }
 }
}
export async function submitPrivateNativeOnce(request,signal,archive,expected,options={}){
 signal.throwIfAborted();
 try{
  await request('submit',AbortSignal.any([signal,AbortSignal.timeout(120000)]),archive,expected);
  return null;
 }catch(e){
  if(!(retryablePrivateNative(e)||e instanceof PrivateNativeAmbiguousSubmitError))throw e;
  options.onUnconfirmed?.(e);
  signal.throwIfAborted();
  // The gateway may already own this ID. Never repeat the POST with project bytes.
  options.onRetry?.('submit',1,e);
  return retryPrivateNative(request,'status',signal,{...options,recoverSubmit:true});
 }
}
const syncSource=p=>typeof p==='string'&&p.length<=512&&!/[^A-Za-z0-9_./-]/.test(p)&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&!s.endsWith('.'));
const syncInteger=(v,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
const syncCoordinate=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=20000;
const syncHash=v=>typeof v==='string'&&v.length===64&&/^[a-f0-9]{64}$/.test(v);
export async function privateReadySyncQuery(origin,fetcher,token,jobId,expected,query,signal){
 if(!privateNativeOrigin(origin)||typeof token!=='string'||token.length<32||token.length>128||/[^A-Za-z0-9_-]/.test(token)||typeof jobId!=='string'||jobId.length!==32||!/^[a-f0-9]{32}$/.test(jobId)||!nativeMainPath(expected?.main)||!['pdflatex','xelatex','lualatex'].includes(expected.engine)||!syncHash(expected.projectSha256)||!syncHash(expected.pdfSha256)||!Array.isArray(expected.paths)||expected.paths.length>4096||!expected.paths.includes(expected.main)||!expected.paths.every(syncSource))throw Error('原生定位快照身份无效。');
 const paths=new Set(expected.paths);
 let request={main:expected.main,engine:expected.engine,projectSha256:expected.projectSha256,direction:query?.direction};
 if(query?.direction==='forward'&&syncSource(query.source)&&paths.has(query.source)&&syncInteger(query.line,1000000))Object.assign(request,{source:query.source,line:query.line});
 else if(query?.direction==='reverse'&&syncInteger(query.page,10000)&&syncCoordinate(query.x)&&syncCoordinate(query.y))Object.assign(request,{page:query.page,x:query.x,y:query.y});
 else throw Error('原生定位查询参数无效。');
 const response=await fetcher(origin+'/rhmath-private-native/sync-query',{method:'POST',headers:{Authorization:'Bearer '+token,'X-RHMath-Job':jobId,'Content-Type':'application/json'},body:JSON.stringify(request),signal,cache:'no-store',credentials:'omit',redirect:'error'});
 if(!response.ok)throw new PrivateNativeHttpError(response.status,'原生定位 HTTP '+response.status);
 const size=response.headers.get('Content-Length')||'';
 if(!/^application\/json(?:;|$)/i.test(response.headers.get('Content-Type')||'')||!/^[0-9]{1,5}$/.test(size)||Number(size)<1||Number(size)>65536||!response.body)throw Error('原生定位响应格式或容量无效。');
 const out=new Uint8Array(Number(size)),reader=response.body.getReader();let offset=0;
 try{for(;;){const part=await reader.read();if(part.done)break;if(offset+part.value.length>out.length){await reader.cancel();throw Error('原生定位响应超限。')}out.set(part.value,offset);offset+=part.value.length}}finally{reader.releaseLock()}
 if(offset!==out.length)throw Error('原生定位响应长度不一致。');
 const report=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out));
 if(!report||report.schema!==1||report.scope!=='native-synctex-cli-query'||report.projectSha256!==expected.projectSha256||report.pdfSha256!==expected.pdfSha256||report.main!==expected.main||report.engine!==expected.engine||report.direction!==request.direction||!syncInteger(report.pages,10000)||request.direction==='reverse'&&request.page>report.pages||!Array.isArray(report.hits)||report.hits.length>256)throw Error('原生定位响应与编译快照不一致。');
 const hits=report.hits.map(hit=>{
  if(request.direction==='forward'&&hit&&syncInteger(hit.page,report.pages)&&syncCoordinate(hit.x)&&syncCoordinate(hit.y))return {page:hit.page,x:hit.x,y:hit.y};
  if(request.direction==='reverse'&&hit&&paths.has(hit.source)&&syncInteger(hit.line,1000000))return {source:hit.source,line:hit.line};
  throw Error('原生定位命中超出编译快照范围。');
 });
 return {direction:report.direction,pages:report.pages,hits};
}

export async function privateNativeRequest(origin,fetcher,token,jobId,action,signal,archive,expected,identity=null){
 if(!privateNativeOrigin(origin)||!/^[A-Za-z0-9_-]{32,128}$/.test(token)||!/^[a-f0-9]{32}$/.test(jobId)||!['submit','status','result','cancel','release'].includes(action))throw Error('私有原生服务请求无效。');
 const headers={'Authorization':'Bearer '+token,'X-RHMath-Job':jobId};
 if(action==='submit'){
  if(!(archive instanceof Uint8Array)||archive.length<22||archive.length>22*MiB||!engines.has(expected?.engine)||!nativeMainPath(expected?.main))throw Error('私有原生工程或编译参数无效。');
  Object.assign(headers,{'Content-Type':'application/zip','X-RHMath-Engine':expected.engine,'X-RHMath-Main':expected.main});
  if(identity!==null){if(!validNativeCacheIdentity(identity))throw Error('私有原生缓存身份无效。');headers['X-RHMath-Cache-Instance']=identity.instance;}
 }
 let r;try{r=await fetcher(origin+'/rhmath-private-native/'+action,{method:'POST',headers,body:action==='submit'?archive:undefined,cache:'no-store',credentials:'omit',redirect:'error',signal})}catch(e){throw new PrivateNativeTransportError('私有原生服务网络请求中断。',e)}
 if(!r.ok){
  let jobMissing=false;
  // Do not mistake a reverse-proxy HTML 404 for an authenticated gateway
  // acknowledgement that the old job is absent.
  if(r.status===404&&action==='release'){
   const size=r.headers.get('Content-Length')||'';
   if(/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')&&/^[0-9]{1,3}$/.test(size)&&Number(size)<=256){
    try{const data=await r.json();jobMissing=data?.error==='job not found'}catch{}
   }
  }
  throw new PrivateNativeHttpError(r.status,'私有原生服务 HTTP '+r.status+(r.status===409?'：已有任务或任务状态不允许。':r.status===403?'：访问令牌或服务来源无效。':''),jobMissing);
 }
 if(action==='result'){
  const size=r.headers.get('Content-Length')||'';
  if(!/^application\/zip(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!/^[0-9]{1,9}$/.test(size)||Number(size)<22||Number(size)>124*MiB||!r.body)throw Error('私有结果格式或长度无效。');
  const out=new Uint8Array(Number(size)),reader=r.body.getReader();let offset=0;
  try{for(;;){let p;try{p=await reader.read()}catch(e){throw new PrivateNativeTransportError('私有结果下载中断。',e)}if(p.done)break;if(offset+p.value.length>out.length){await reader.cancel();throw Error('结果超限。')}out.set(p.value,offset);offset+=p.value.length}}finally{reader.releaseLock()}
  if(offset!==out.length)throw new PrivateNativeTransportError('结果下载未达到声明长度。');return out;
 }
 const size=r.headers.get('Content-Length')||'';
 const invalidResponse=message=>action==='submit'?new PrivateNativeAmbiguousSubmitError(message):Error(message);
 if(!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!/^[0-9]{1,6}$/.test(size)||Number(size)>240000)throw invalidResponse('私有服务状态格式无效。');
 let data;try{data=await r.json()}catch(e){if(e?.name==='SyntaxError')throw invalidResponse('私有服务 JSON 格式无效。');throw new PrivateNativeTransportError('私有服务响应读取中断。',e)}
 if(action==='status'&&(!['active','ready','failed','cancelled','quarantined'].includes(data?.status)||typeof data.log!=='string'||data.log.length>32768))throw Error('私有任务状态无效。');
 if(action==='submit'&&(r.status!==202||data?.job!==jobId||data.status!=='accepted'))throw invalidResponse('任务提交未确认。');
 if(action==='cancel'&&(r.status!==202||data?.status!=='cancelling'))throw Error('取消请求未获有效确认。');
 if(action==='release'&&(r.status!==200||data?.status!=='released'))throw Error('释放请求未获有效确认。');
 return data;
}


// Administrator-generated offline catalog; no project files, network or font binaries.
const fontProbes=new Set(['FandolSong-Regular.otf','FandolSong-Bold.otf','FandolHei-Regular.otf','FandolHei-Bold.otf','FandolKai-Regular.otf','FandolFang-Regular.otf','latinmodern-math.otf','texgyretermes-math.otf','texgyretermes-regular.otf','texgyretermes-bold.otf','texgyretermes-italic.otf','texgyretermes-bolditalic.otf','texgyreheros-regular.otf','texgyreheros-bold.otf','texgyreheros-italic.otf','texgyreheros-bolditalic.otf']);
export const FONT_CATALOG_MAX_BYTES=32*MiB;
export function parseNativeFontCatalog(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>FONT_CATALOG_MAX_BYTES)throw Error('字体目录超出 32 MiB 限额。');
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('字体目录 JSON 无效。')}
 const count=x=>Number.isSafeInteger(x)&&x>=0;
 const text=(x,required=false)=>typeof x==='string'&&(!required||x.length>0)&&encoder.encode(x).length<=512&&!/[\x00-\x1f\x7f]/.test(x);
 if(!r||r.schema!==1||r.release!=='2026'||typeof r.imageId!=='string'||!/^sha256:[a-f0-9]{64}$/.test(r.imageId)||!Array.isArray(r.texliveFiles)||r.texliveFiles.length>32768||!Array.isArray(r.fontconfigFaces)||r.fontconfigFaces.length>8192||!count(r.texliveOmitted)||!count(r.fontconfigOmitted))throw Error('字体目录版本、镜像或容量无效。');
 const files=new Set();
 for(const p of r.texliveFiles){
  if(!dependencyPath(p)||!/^fonts\/(?:opentype|truetype|type1)\//.test(p)||!/\.(?:otf|ttf|ttc|otc|pfb|pfa)$/i.test(p)||files.has(p))throw Error('字体目录文件路径无效或重复。');
  files.add(p);
 }
 const faces=new Set();
 for(const f of r.fontconfigFaces){
  if(!f||!text(f.family,true)||!text(f.style)||!dependencyPath(f.file)||f.file.includes('/')||!count(f.index)||f.index>999999999)throw Error('字体目录字体面无效。');
  const k=JSON.stringify([f.family,f.style,f.file,f.index]);if(faces.has(k))throw Error('字体目录字体面重复。');faces.add(k);
 }
 const probes=r.fontProbes??[];
 if(!Array.isArray(probes)||(r.fontProbes!==undefined&&probes.length!==fontProbes.size))throw Error('字体目录探针数量无效。');
 const seen=new Set();
 for(const p of probes){if(!p||!fontProbes.has(p.file)||seen.has(p.file)||!['texlive','other-tree','missing','unavailable'].includes(p.status))throw Error('字体目录探针无效。');seen.add(p.file);}
 return {imageId:r.imageId,texliveFiles:r.texliveFiles,fontconfigFaces:r.fontconfigFaces,texliveOmitted:r.texliveOmitted,fontconfigOmitted:r.fontconfigOmitted,fontProbes:probes};
}
export function searchNativeFonts(catalog,query,scope='all',offset=0){
 if(!['all','texlive','fontconfig','probes'].includes(scope)||!Number.isSafeInteger(offset)||offset<0)throw Error('字体搜索参数无效。');
 const q=String(query).trim().toLowerCase().slice(0,256),rows=[];let total=0;
 const add=(kind,name,detail)=>{if(q&&!(name+' '+detail).toLowerCase().includes(q))return;if(total>=offset&&rows.length<100)rows.push({kind,name,detail});total++;};
 if(scope==='all'||scope==='probes')for(const p of catalog.fontProbes)add('probe',p.file,p.status);
 if(scope==='all'||scope==='texlive')for(const p of catalog.texliveFiles)add('texlive',p.split('/').at(-1),p);
 if(scope==='all'||scope==='fontconfig')for(const f of catalog.fontconfigFaces)add('fontconfig',f.family,f.style+' · '+f.file+' · face '+f.index);
 return {rows,total};
}


// Standalone original XeLaTeX font proof; never interpolate arbitrary TeX.
const sampleProfiles={
 chinese:{font:'FandolSong-Regular.otf',points:[0x4e2d,0x6587,0x6570,0x5b66,0x9ad8,0x7b49,0x6574,0x6570]},
 sans:{font:'FandolHei-Regular.otf',points:[0x4e2d,0x6587,0x6570,0x5b66,0x5b9a,0x7406]},
 math:{font:'latinmodern-math.otf',points:[0x3b1,0x2211,0x222b,0x221a,0x2200,0x2208,0x2264,0x1d538]},
 termes:{font:'texgyretermes-math.otf',points:[0x3b1,0x2211,0x222b,0x221a,0x2200,0x2208,0x2264,0x1d538]}
};
export function nativeFontSample(profile,extra=''){
 if(!Object.hasOwn(sampleProfiles,profile))throw Error('不支持的字体样张类型。');
 if(typeof extra!=='string'||extra.length>1024)throw Error('附加字符超出限额。');
 const {font,points}=sampleProfiles[profile],all=new Set(points);
 for(const token of extra.trim().split(/[\s,，]+/).filter(Boolean)){
  if(!/^U\+[0-9A-Fa-f]{4,6}$/.test(token))throw Error('附加字符须使用 U+XXXX Unicode 码位。');
  const n=parseInt(token.slice(2),16);
  if(n<32||n>0x10ffff||(n>=0xd800&&n<=0xdfff)||n===0xfffd)throw Error('无效 Unicode 码位。');
  all.add(n);if(all.size>64)throw Error('最多测试 64 个不同码位。');
 }
 const math=profile==='math'||profile==='termes';
 const rows=[...all].map(n=>{
  const hex=n.toString(16).toUpperCase().padStart(4,'0');
  // Hex digits are the only variable TeX tokens. \iffontchar tests the selected
  // native face, not font fallback or glyph shaping.
  return '\\RHCheck{'+hex+'}';
 });
 const lines=[
 '% !TeX program = xelatex',
 '\\documentclass[11pt]{article}',
 '\\usepackage[a4paper,margin=25mm]{geometry}',
 '\\usepackage{fontspec}',
 ...(math?['\\usepackage{unicode-math}','\\setmathfont{'+font+'}']:[]),
 '\\newfontface\\RHProbe{'+font+'}',
 '\\newcommand{\\RHCheck}[1]{%',
 '  \\noindent\\texttt{U+#1}\\quad%',
 '  {\\RHProbe\\iffontchar\\font"#1\\relax%',
 '    \\char"#1\\relax\\quad\\normalfont PRESENT%',
 '    \\typeout{RHMathFontCoverage: U+#1 PRESENT}%',
 '  \\else\\normalfont MISSING%',
 '    \\typeout{RHMathFontCoverage: U+#1 MISSING}%',
 '  \\fi}\\par}',
 '\\begin{document}',
 '\\section*{RHMath Font Coverage}',
 '\\noindent Font file: \\texttt{'+font+'}\\par',
 '\\noindent Single-face glyph availability, not shaping or print certification.\\par\\medskip',
 ...(math?['\\[\\int_0^1 x^2\\,dx=\\frac13,\\qquad \\sum_{k=1}^{n}k=\\frac{n(n+1)}2\\]']:[]),
 ...rows,'\\end{document}',''
 ];
 return lines.join('\n');
}


export function nativeFontCoverage(source,log){
 const expected=[...source.matchAll(/^\\RHCheck\{([0-9A-F]{4,6})\}$/gm)].map(m=>'U+'+m[1]);
 if(!expected.length||expected.length>64||new Set(expected).size!==expected.length)throw Error('字体样张预期码位无效。');
 const allowed=new Set(expected),found=new Map();
 for(const m of log.matchAll(/^RHMathFontCoverage: (U\+[0-9A-F]{4,6}) (PRESENT|MISSING)\s*$/gm)){
  if(!allowed.has(m[1])||found.has(m[1]))throw Error('字体样张日志包含重复或意外码位。');
  found.set(m[1],m[2]);
 }
 return {complete:found.size===expected.length,rows:expected.map(codepoint=>({codepoint,status:found.get(codepoint)||'UNVERIFIED'}))};
}


// Only explicit, literal \include lines in a conventional main file are
// eligible. This is a partial draft, never a publication or cache result.
export function nativeChapterPreview(entries,main,engine,chapter){
 nativeProjectCheck(entries,main,engine);
 if(typeof chapter!=='string'||!(/^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/).test(chapter)||chapter.endsWith('.tex')||!dependencyPath(chapter+'.tex')||chapter+'.tex'===main)throw Error('章节须为工程内 ASCII 路径，不含 .tex 后缀。');
 if(!entries.some(([name])=>name===chapter+'.tex'))throw Error('工程内没有该章节文件。');
 let source;
 try{source=new TextDecoder('utf-8',{fatal:true}).decode(entries.find(([name])=>name===main)[1])}catch{throw Error('章节试编主文件必须为 UTF-8。')}
 if(/\\includeonly\b/.test(source))throw Error('主文件已有 includeonly，不能自动插入章节试编设置。');
 const lines=source.split('\n');
 const begins=lines.map((line,i)=>/^\s*\\begin\{document\}\s*(?:%[^\r\n]*)?\r?$/.test(line)?i:-1).filter(i=>i>=0);
 if(begins.length!==1)throw Error('章节试编要求独立一行的 begin{document}。');
 const includes=lines.slice(begins[0]+1).map(line=>line.match(/^\s*\\include\{([A-Za-z0-9_][A-Za-z0-9_.\/-]*)\}\s*(?:%[^\r\n]*)?\r?$/)?.[1]).filter(Boolean);
 if(includes.filter(x=>x===chapter).length!==1)throw Error('仅支持主文件中恰好一次独立的字面 include{章节路径}。');
 lines.splice(begins[0],0,'\\includeonly{'+chapter+'}');
 const doc=lines.join('\n'),preview=entries.map(([name,bytes])=>[name,name===main?encoder.encode(doc):bytes]);
 nativeProjectCheck(preview,main,engine);
 return {entries:preview,doc,chapter,otherIncludes:[...new Set(includes.filter(x=>x!==chapter))]};
}


export function nativeChapterEvidence(draft,dependencies){
 if(dependencies?.recorder!=='present')return 'unverified';
 const paths=new Set(dependencies.entries.filter(e=>e.kind==='project').map(e=>e.path));
 if(!paths.has(draft.chapter+'.tex'))return 'unverified';
 if(draft.otherIncludes.some(path=>paths.has(path+'.tex')))return 'other-chapter-observed';
 return dependencies.omitted||dependencies.externalInputs?'partial':'observed';
}


export const PACKAGE_CATALOG_MAX_BYTES=32*MiB;
export function parseNativePackageCatalog(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>PACKAGE_CATALOG_MAX_BYTES)throw Error('宏包目录超过 32 MiB。');
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('宏包目录 JSON 无效。')}
 if(r?.resources===undefined&&bytes.length>8*MiB)throw Error('普通宏包目录超过 8 MiB。');
 if(!r||r.schema!==1||r.release!=='2026'||r.scheme!=='scheme-full'||typeof r.imageId!=='string'||!/^sha256:[a-f0-9]{64}$/.test(r.imageId)||typeof r.tlpdbSha256!=='string'||!/^[a-f0-9]{64}$/.test(r.tlpdbSha256)||!Array.isArray(r.packages)||!r.packages.length||r.packages.length>32768)throw Error('宏包目录环境或容量无效。');
 const seen=new Set(),packages=[];
 for(const p of r.packages){
  if(!p||typeof p.name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(p.name)||seen.has(p.name)||!Number.isSafeInteger(p.revision)||p.revision<0||p.revision>999999999||typeof p.category!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(p.category))throw Error('宏包名称、修订号或分类无效。');
  seen.add(p.name);packages.push({name:p.name,revision:p.revision,category:p.category});
 }
 if(!packages.some(p=>p.name==='scheme-full'&&p.category==='Scheme'))throw Error('宏包目录未登记完整安装方案。');
 packages.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
 const result={schema:1,release:'2026',scheme:'scheme-full',imageId:r.imageId,tlpdbSha256:r.tlpdbSha256,packages};
 if(r.resources===undefined){if(r.publicationLookup!==undefined)throw Error('中文出版资源解析报告缺少资源目录。');return result;}
 if(!Array.isArray(r.resources)||r.resources.length>65536)throw Error('资源文件索引容量无效。');
 const owners=new Map(packages.filter(p=>p.category==='Package').map(p=>[p.name,p.revision])),paths=new Set(),resources=[];
 for(const row of r.resources){
  if(!row||typeof row.name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,235}\.(?:sty|cls|bst)$/.test(row.name)||!dependencyPath(row.path)||row.path.split('/').at(-1)!==row.name||!owners.has(row.package)||owners.get(row.package)!==row.revision||typeof row.present!=='boolean')throw Error('资源文件索引路径、归属或修订号无效。');
  const key=row.package+'\0'+row.path;
  if(paths.has(key))throw Error('资源文件索引重复。');
  paths.add(key);resources.push({name:row.name,path:row.path,package:row.package,revision:row.revision,present:row.present});
 }
 const withResources={...result,resources};
 if(r.publicationLookup===undefined)return withResources;
 const profileNames=['ctexart.cls','ctexbook.cls','elegantbook.cls','elegantnote.cls','elegantpaper.cls','amsmath.sty','amsthm.sty','amssymb.sty','fontspec.sty','xeCJK.sty','unicode-math.sty','hyperref.sty','tikz.sty','pgfplots.sty','biblatex.sty','imakeidx.sty','geometry.sty','fancyhdr.sty','plain.bst'];
 const lookup=r.publicationLookup, statuses=['resolved','not-found','outside-distribution','unreadable','unregistered','ambiguous','error'];
 if(!lookup||lookup.profile!=='zh-math-xelatex-v1'||!Array.isArray(lookup.rows)||lookup.rows.length!==profileNames.length)throw Error('中文出版资源解析报告格式无效。');
 const rows=lookup.rows.map((row,i)=>{
  const name=profileNames[i],program=name.endsWith('.bst')?'bibtex':'xelatex';
  if(!row||row.name!==name||row.program!==program||!statuses.includes(row.status))throw Error('中文出版资源解析身份无效。');
  if(row.status!=='resolved'){
   if(Object.keys(row).sort().join(',')!=='name,program,status')throw Error('中文出版资源解析失败记录无效。');
   return {name,program,status:row.status};
  }
  if(Object.keys(row).sort().join(',')!=='name,package,path,program,revision,status'||!resources.some(x=>x.name===name&&x.path===row.path&&x.package===row.package&&x.revision===row.revision&&x.present)||resources.filter(x=>x.name===name&&x.path===row.path&&x.present).length!==1)throw Error('中文出版资源解析归属与目录不一致。');
  return {name,program,status:row.status,path:row.path,package:row.package,revision:row.revision};
 });
 return {...withResources,publicationLookup:{profile:lookup.profile,rows}};
}
// Publication report is imported, never executed or treated as a signature.
export const PUBLICATION_AUDIT_MAX_BYTES=4*MiB;
export function parseNativePublicationAudit(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>PUBLICATION_AUDIT_MAX_BYTES)throw Error('PDF 出版预检报告超过 4 MiB。');
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('PDF 出版预检 JSON 无效。')}
 const count=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!r||r.schema!==1||r.scope!=='pdf-publication-preflight'||typeof r.pdfSha256!=='string'||r.pdfSha256.length!==64||!/^[a-f0-9]{64}$/.test(r.pdfSha256)||!count(r.pages,1,10000)||r.expectedPages!==null&&!count(r.expectedPages,1,10000)||!Array.isArray(r.fonts)||r.fonts.length>4096||!count(r.markersChecked,0,64)||!Array.isArray(r.missingMarkerPositions)||r.missingMarkerPositions.length>r.markersChecked||typeof r.requireExplicitUnicodeMaps!=='boolean'||typeof r.passed!=='boolean'||!Array.isArray(r.blockers))throw Error('PDF 出版预检报告格式无效。');
 const fonts=r.fonts.map(f=>{
  if(!f||typeof f.name!=='string'||!f.name||f.name.length>512||/[\s\x00-\x1f\x7f]/u.test(f.name)||['embedded','subset','explicitUnicodeMap'].some(k=>typeof f[k]!=='boolean')||!count(f.object,0,Number.MAX_SAFE_INTEGER)||!count(f.generation,0,65535))throw Error('PDF 出版预检字体记录无效。');
  return {name:f.name,embedded:f.embedded,subset:f.subset,explicitUnicodeMap:f.explicitUnicodeMap,object:f.object,generation:f.generation};
 });
 const missing=r.missingMarkerPositions;
 if(missing.some((n,i)=>!count(n,1,r.markersChecked)||i>0&&n<=missing[i-1]))throw Error('PDF 出版预检文本标记位置无效。');
 const withoutMaps=fonts.filter(f=>!f.explicitUnicodeMap).length,blockers=[];
 if(r.expectedPages!==null&&r.pages!==r.expectedPages)blockers.push('page-count');
 if(!fonts.length||fonts.some(f=>!f.embedded))blockers.push('font-embedding');
 if(missing.length)blockers.push('text-markers');
 if(r.requireExplicitUnicodeMaps&&withoutMaps)blockers.push('explicit-unicode-maps');
 if(r.fontsWithoutExplicitUnicodeMap!==withoutMaps||r.blockers.length!==blockers.length||r.blockers.some((b,i)=>b!==blockers[i])||r.passed!==(blockers.length===0))throw Error('PDF 出版预检状态与证据矛盾。');
 return {schema:1,scope:r.scope,pdfSha256:r.pdfSha256,pages:r.pages,expectedPages:r.expectedPages,fonts,fontsWithoutExplicitUnicodeMap:withoutMaps,markersChecked:r.markersChecked,missingMarkerPositions:[...missing],requireExplicitUnicodeMaps:r.requireExplicitUnicodeMaps,blockers,passed:r.passed};
}
export async function matchNativePublicationAudit(report,pdf,hash=digest){
 if(!report||!(pdf instanceof Uint8Array)||pdf.length<100||pdf.length>64*MiB)throw Error('缺少有效的当前原生 PDF。');
 if(await hash(pdf)!==report.pdfSha256)throw Error('出版预检报告与当前 PDF 的 SHA-256 不一致。');
 return report;
}

export const PACKAGE_AUDIT_MAX_BYTES=32*1024*1024;
const SELECTED_AUDIT_MAX_BYTES=1024*1024;
const distributionScope='installed-individual-package-distribution-runfile-presence';
const auditReasons=['missing','outside','nonregular','unreadable'];
export function parseNativePackageFileAudit(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>PACKAGE_AUDIT_MAX_BYTES)throw Error('宏包文件审计报告超过 32 MiB。');
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Error('宏包文件审计 JSON 无效。')}
 const full=r?.scope===distributionScope;
 if(!full&&bytes.length>SELECTED_AUDIT_MAX_BYTES)throw Error('指定宏包审计报告超过 1 MiB。');
 if(!r||r.schema!==1||r.release!=='2026'||(!full&&r.scope!=='distribution-runfile-presence')||typeof r.imageId!=='string'||r.imageId.length!==71||!/^sha256:[a-f0-9]{64}$/.test(r.imageId)||typeof r.tlpdbSha256!=='string'||r.tlpdbSha256.length!==64||!/^[a-f0-9]{64}$/.test(r.tlpdbSha256)||!Array.isArray(r.packages)||(!full&&!r.packages.length)||r.packages.length>(full?32768:32))throw Error('宏包文件审计身份或容量无效。');
 let total=0;const seen=new Set(),packages=[];
 for(const p of r.packages){
  if(!p||typeof p.name!=='string'||/[^A-Za-z0-9_.+-]/.test(p.name)||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(p.name)||seen.has(p.name)||['revision','distributionRunfiles','otherRunfiles','present','omitted'].some(k=>!Number.isSafeInteger(p[k])||p[k]<0)||p.revision>999999999)throw Error('宏包文件审计包名或计数无效。');
  seen.add(p.name);total+=p.distributionRunfiles+p.otherRunfiles;
  if(p.distributionRunfiles+p.otherRunfiles>20000||total>(full?32768*20000:20000)||!p.problems||Object.keys(p.problems).sort().join(',')!==auditReasons.slice().sort().join(',')||auditReasons.some(k=>!Number.isSafeInteger(p.problems[k])||p.problems[k]<0||p.problems[k]>20000)||!Array.isArray(p.examples)||p.examples.length>20)throw Error('宏包文件审计问题或容量无效。');
  const problems=Object.fromEntries(auditReasons.map(k=>[k,p.problems[k]])),bad=Object.values(problems).reduce((a,b)=>a+b,0);
  if(p.present+bad!==p.distributionRunfiles||p.omitted+p.examples.length!==bad||p.status!==(bad?'issues':p.distributionRunfiles?'present':'not-covered'))throw Error('宏包文件审计状态与计数矛盾。');
  const paths=new Set(),exampleCounts=Object.fromEntries(auditReasons.map(k=>[k,0]));
  const examples=p.examples.map(e=>{
   if(!e||Object.keys(e).sort().join(',')!=='path,reason'||!dependencyPath(e.path)||!auditReasons.includes(e.reason)||paths.has(e.path)||++exampleCounts[e.reason]>problems[e.reason])throw Error('宏包文件审计问题路径无效。');
   paths.add(e.path);return {path:e.path,reason:e.reason};
  });
  packages.push({name:p.name,revision:p.revision,distributionRunfiles:p.distributionRunfiles,otherRunfiles:p.otherRunfiles,present:p.present,omitted:p.omitted,problems,examples,status:p.status});
 }
 const base={schema:1,release:'2026',scope:r.scope,imageId:r.imageId,tlpdbSha256:r.tlpdbSha256,packages:packages.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)};
 if(!full)return base;
 if(!Array.isArray(r.failedPackages)||r.failedPackages.length+packages.length>32768||!r.failedPackages.length&&!packages.length)throw Error('全发行版审计覆盖范围无效。');
 const failedPackages=[];
 for(const name of r.failedPackages){
  if(typeof name!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,127}$/.test(name)||seen.has(name))throw Error('全发行版审计失败包名重复或无效。');
  seen.add(name);failedPackages.push(name);
 }
 const counts={packages:seen.size,audited:packages.length,failed:failedPackages.length,distributionRunfiles:0,present:0,otherRunfiles:0,packagesWithIssues:0,packagesWithoutDistributionRunfiles:0};
 for(const p of packages){counts.distributionRunfiles+=p.distributionRunfiles;counts.present+=p.present;counts.otherRunfiles+=p.otherRunfiles;counts.packagesWithIssues+=Number(p.status==='issues');counts.packagesWithoutDistributionRunfiles+=Number(p.status==='not-covered');}
 const complete=!failedPackages.length,distributionPresencePassed=complete&&counts.distributionRunfiles>0&&counts.present===counts.distributionRunfiles&&!counts.packagesWithIssues;
 if(!r.counts||Object.keys(r.counts).length!==Object.keys(counts).length||Object.keys(counts).some(k=>r.counts[k]!==counts[k])||r.complete!==complete||r.distributionPresencePassed!==distributionPresencePassed)throw Error('全发行版审计汇总与证据矛盾。');
 return {...base,failedPackages:failedPackages.sort(),counts,complete,distributionPresencePassed};
}
export function matchNativePackageFileAudit(audit,catalog){
 if(!audit)return {status:'empty',rows:[],counts:{present:0,issues:0,uncovered:0}};
 if(!catalog||audit.imageId!==catalog.imageId||audit.tlpdbSha256!==catalog.tlpdbSha256)return {status:catalog?'different-environment':'catalog-required',rows:[],counts:{present:0,issues:0,uncovered:0}};
 const installed=new Map(catalog.packages.map(p=>[p.name,p])),counts={present:0,issues:0,uncovered:0};
 if(audit.packages.some(p=>installed.get(p.name)?.category!=='Package'||installed.get(p.name)?.revision!==p.revision))return {status:'catalog-conflict',rows:[],counts};
 if(audit.scope===distributionScope){
  const all=new Set([...audit.packages.map(p=>p.name),...audit.failedPackages]);
  const individual=catalog.packages.filter(p=>p.category==='Package');
  if(individual.length!==all.size||individual.some(p=>!all.has(p.name)))return {status:'catalog-conflict',rows:[],counts};
 }
 const rows=audit.packages.map(p=>{
  const coverage=p.status==='issues'?'issues':p.status!=='present'||p.otherRunfiles?'uncovered':'present';
  counts[coverage]++;
  return {...p,coverage};
 });
 return {status:'matched',rows,counts,failedPackages:audit.failedPackages||[],distribution:audit.scope===distributionScope?{counts:audit.counts,complete:audit.complete,distributionPresencePassed:audit.distributionPresencePassed}:null};
}

// A missing file can already belong to a registered package. Only the
// exact same installed database may corroborate this; never infer a package
// name from a filename, and never trigger tlmgr from a compilation report.
export function nativeMissingPackageReview(deps,catalog){
 const inv=deps?.packageInventory;
 if(!deps?.missing?.length)return {status:'empty',rows:[],repairCandidates:[]};
 if(!inv||inv.status!=='available')return {status:'unavailable',rows:[],repairCandidates:[]};
 const matched=!!catalog&&catalog.tlpdbSha256===inv.tlpdbSha256;
 const installed=matched?new Map(catalog.packages.map(p=>[p.name,p])):new Map();
 const byFile=new Map((inv.missingCandidates||[]).map(row=>[row.file,row]));
 const repairCandidates=new Set();
 const rows=deps.missing.map(file=>{
  const row=byFile.get(file),choices=row?.packages||[];
  let status;
  if(file.includes('/'))status='project-path';
  else if(!row)status='no-evidence';
  else if(!choices.length)status='unmapped';
  else if(row.truncated||choices.length!==1)status='ambiguous';
  else if(!matched)status='catalog-required';
  else {
   const p=choices[0],known=installed.get(p.name);
   if(!known||known.revision!==p.revision)status='catalog-conflict';
   else if(known.category!=='Package'||/^(?:scheme-|collection-|00texlive)/i.test(known.name))status='not-individual';
   else {status='registered-candidate';repairCandidates.add(p.name)}
  }
  return {file,status,packages:choices.map(p=>({name:p.name,revision:p.revision}))};
 });
 return {status:matched?'matched':catalog?'different-database':'catalog-required',rows,repairCandidates:[...repairCandidates].sort()};
}
export function searchNativePackages(catalog,query,category='',offset=0){
 if(typeof category!=='string'||!Number.isSafeInteger(offset)||offset<0)throw Error('宏包查询参数无效。');
 const q=String(query).trim().toLowerCase().slice(0,256);
 const rows=[];let total=0;
 for(const p of catalog.packages){
  if(category&&p.category!==category)continue;
  if(q&&!(p.name+' '+p.revision+' '+p.category).toLowerCase().includes(q))continue;
  if(total>=offset&&rows.length<100)rows.push(p);
  total++;
 }
 return {rows,total};
}
export function compareNativePackageCatalogs(previous,current){
 const old=new Map(previous.packages.map(p=>[p.name,p])),next=new Map(current.packages.map(p=>[p.name,p]));
 const counts={added:0,removed:0,updated:0,downgraded:0,categoryChanged:0},rows=[];
 for(const name of [...new Set([...old.keys(),...next.keys()])].sort()){
  const a=old.get(name),b=next.get(name);
  const change=!a?'added':!b?'removed':a.revision<b.revision?'updated':a.revision>b.revision?'downgraded':a.category!==b.category?'categoryChanged':null;
  if(!change)continue;
  counts[change]++;
  if(rows.length<100)rows.push({name,change,previous:a??null,current:b??null});
 }
 return {counts,rows,omitted:Object.values(counts).reduce((a,b)=>a+b,0)-rows.length,sameDatabase:previous.tlpdbSha256===current.tlpdbSha256,sameImage:previous.imageId===current.imageId};
}


// Large native-only archive: retain the compressed bytes, not every unpacked file.
// Server remains authoritative for full input and build policy.
export const NATIVE_ARCHIVE_LIMIT=22*MiB;
export const NATIVE_ARCHIVE_FILES=2048;
function inspectNativeLargeZip(bytes){
 const archive=inspectArchive(bytes,{maxArchive:NATIVE_ARCHIVE_LIMIT,maxBytes:100*MiB,maxFiles:NATIVE_ARCHIVE_FILES,pathOf:name=>{
  if(!dependencyPath(name))throw Error('大型原生 ZIP 路径无效。');
  return name;
 }});
 for(const e of archive)if(e.size>64*MiB||e.name===NATIVE_MANIFEST&&e.size>16384)throw Error('大型原生 ZIP 单文件超限。');
 return archive;
}

const nativeLargeTextPath=/\.(?:tex|ltx|sty|cls|def|cfg|clo|fd|ldf|bib|bst|bbx|cbx|lbx|tikz|lua|mp|asy|ist|xdy|txt|md|json|csv|svg)$/i;
export const NATIVE_LARGE_TEXT_LIMIT=MiB;
export function openNativeArchive(bytes){
 const archive=inspectNativeLargeZip(bytes);
 const entries=new Map(archive.map(e=>[e.name,e]));
 const files=archive.map(e=>({path:e.name,size:e.size,packed:e.compressed.length,
  // Path-only eligibility, not proof of a standalone document. Avoid
  // decompressing every candidate during lazy directory browsing.
  mainCandidate:nativeMainPath(e.name),
  readable:e.size<=NATIVE_LARGE_TEXT_LIMIT&&nativeLargeTextPath.test(e.name)}))
  .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const mainCandidates=files.filter(f=>f.mainCandidate).map(f=>f.path);
 const total=files.reduce((n,f)=>n+f.size,0);
 return {files,mainCandidates,total,async readText(path){
  const e=entries.get(path);
  if(!e||e.size>NATIVE_LARGE_TEXT_LIMIT||!nativeLargeTextPath.test(path))throw Error('仅支持按需读取 1 MiB 内的文本源码。');
  const [[,data]]=await extractArchive([e]);
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data)}
  catch{throw Error('该文件不是有效 UTF-8 文本。')}
 }};
}
export function searchNativeArchiveFiles(catalog,query,scope='all',offset=0){
 if(!['all','main','text'].includes(scope)||!Number.isSafeInteger(offset)||offset<0)throw Error('大型工程查询参数无效。');
 const q=String(query).trim().toLowerCase().slice(0,256),rows=[];let total=0;
 for(const f of catalog.files){
  if(scope==='main'&&!f.mainCandidate||scope==='text'&&!f.readable||q&&!f.path.toLowerCase().includes(q))continue;
  if(total>=offset&&rows.length<100)rows.push(f);
  total++;
 }
 return {rows,total};
}
export async function prepareNativeArchive(bytes,main,engine,hash=digest){
 const archive=inspectNativeLargeZip(bytes);
 const empty=new Uint8Array();
 nativeProjectCheck(archive.map(e=>[e.name,empty]),main,engine);
 const paths=archive.map(e=>e.name);
 const rows=[];let total=0,manifest;
 for(const e of archive){
  const [[name,data]]=await extractArchive([e]);
  total+=data.byteLength;
  rows.push(hex(encoder.encode(name))+':'+data.byteLength+':'+await hash(data)+'\n');
  if(name===NATIVE_MANIFEST)manifest=data;
 }
 const config=nativeManifestConfig(manifest,paths,main,engine);
 const projectSha256=await hash(encoder.encode('RHMath-native-project-v1\n'+rows.sort().join('')));
 return {expected:{main,engine,projectSha256,...config},files:archive.length,bytes:total};
}


// Edits are bounded, in-memory overlays. Rebuilding keeps the original
// compressed streams for unchanged files, without inflating the whole project.
export const NATIVE_LARGE_EDIT_LIMIT=8*MiB;
function largeEditable(path,size){
 return path!==NATIVE_MANIFEST&&nativeLargeTextPath.test(path)&&size<=NATIVE_LARGE_TEXT_LIMIT;
}
const normalizedLargeText=s=>s.replace(/\r\n?/g,'\n');
function checkLargePatches(archive,patches){
 if(!(patches instanceof Map)||patches.size>NATIVE_ARCHIVE_FILES)throw Error('大型工程修改集合无效。');
 const entries=new Map(archive.map(e=>[e.name,e]));
 let total=0,expanded=archive.reduce((n,e)=>n+e.size,0);
 for(const [path,data] of patches){
  const e=entries.get(path);
  if(!e||!largeEditable(path,e.size)||!(data instanceof Uint8Array)||data.length>NATIVE_LARGE_TEXT_LIMIT)throw Error('大型工程修改路径或大小无效。');
  new TextDecoder('utf-8',{fatal:true}).decode(data);
  total+=data.length;expanded+=data.length-e.size;
 }
 if(total>NATIVE_LARGE_EDIT_LIMIT||expanded>100*MiB)throw Error('大型工程修改超过 8 MiB 或解压总量超过 100 MiB。');
}
export async function stageNativeArchiveText(catalog,patches,path,text){
 const file=catalog.files.find(f=>f.path===path);
 if(!file||!largeEditable(path,file.size)||typeof text!=='string'||text.length>NATIVE_LARGE_TEXT_LIMIT)throw Error('仅可修改 1 MiB 内的现有 UTF-8 源码（构建清单除外）。');
 const original=await catalog.readText(path),data=encoder.encode(normalizedLargeText(text));
 if(data.length>NATIVE_LARGE_TEXT_LIMIT)throw Error('修改后源码超过 1 MiB。');
 const next=new Map(patches);
 if(normalizedLargeText(original)===normalizedLargeText(text))next.delete(path);
 else next.set(path,data);
 let size=0,total=catalog.total;
 for(const [name,value] of next){
  const f=catalog.files.find(row=>row.path===name);
  if(!f||!largeEditable(name,f.size)||!(value instanceof Uint8Array)||value.length>NATIVE_LARGE_TEXT_LIMIT)throw Error('大型工程修改集合无效。');
  size+=value.length;total+=value.length-f.size;
 }
 if(size>NATIVE_LARGE_EDIT_LIMIT||total>100*MiB)throw Error('大型工程修改超过 8 MiB 或解压总量超过 100 MiB。');
 return next;
}
export function rebuildNativeArchive(bytes,patches){
 const archive=inspectNativeLargeZip(bytes);
 checkLargePatches(archive,patches);
 if(!patches.size)return bytes;
 const rows=archive.map(e=>{
  const modified=patches.get(e.name),name=encoder.encode(e.name);
  return {name,method:modified?0:e.method,data:modified??e.compressed,
   size:modified?modified.length:e.size,crc:modified?zipCrc32(modified):e.crc};
 });
 return writeNativeLargeRows(rows);
}
function writeNativeLargeRows(rows){
 const localSize=rows.reduce((n,r)=>n+30+r.name.length+r.data.length,0);
 const centralSize=rows.reduce((n,r)=>n+46+r.name.length,0);
 if(localSize+centralSize+22>NATIVE_ARCHIVE_LIMIT)throw Error('修改后 ZIP 超过 22 MiB；请减少修改或附件。');
 const out=new Uint8Array(localSize+centralSize+22),view=new DataView(out.buffer);
 const w16=(p,n)=>view.setUint16(p,n,true),w32=(p,n)=>view.setUint32(p,n,true);
 let l=0,c=localSize;
 for(const r of rows){
  w32(l,0x04034b50);w16(l+4,20);w16(l+6,0x800);w16(l+8,r.method);w16(l+12,33);
  w32(l+14,r.crc);w32(l+18,r.data.length);w32(l+22,r.size);w16(l+26,r.name.length);
  out.set(r.name,l+30);out.set(r.data,l+30+r.name.length);
  w32(c,0x02014b50);w16(c+4,20);w16(c+6,20);w16(c+8,0x800);w16(c+10,r.method);w16(c+14,33);
  w32(c+16,r.crc);w32(c+20,r.data.length);w32(c+24,r.size);w16(c+28,r.name.length);w32(c+42,l);
  out.set(r.name,c+46);
  l+=30+r.name.length+r.data.length;c+=46+r.name.length;
 }
 w32(c,0x06054b50);w16(c+8,rows.length);w16(c+10,rows.length);w32(c+12,centralSize);w32(c+16,localSize);
 return out;
}


// Structural changes create a new complete archive. Never rewrite TeX
// references implicitly: callers must review \input, bibliography and graphics.
export function mutateNativeArchive(bytes,main,engine,operation){
 const archive=inspectNativeLargeZip(bytes),empty=new Uint8Array();
 nativeProjectCheck(archive.map(e=>[e.name,empty]),main,engine);
 if(!operation||!['add','rename','delete'].includes(operation.kind))throw Error('大型工程文件操作无效。');
 const {kind,path,target}=operation,known=new Set(archive.map(e=>e.name));
 if(!dependencyPath(path)||path.toLowerCase()===NATIVE_MANIFEST.toLowerCase())throw Error('文件路径无效或为受保护构建清单。');
 if(kind!=='add'&&(!known.has(path)||path===main))throw Error('文件不存在或为当前编译主文件。');
 if(kind==='add'&&(known.has(path)||!largeEditable(path,0)))throw Error('只能新增未存在的文本源码。');
 if(kind==='rename'&&(!dependencyPath(target)||target.toLowerCase()===NATIVE_MANIFEST.toLowerCase()||known.has(target)))throw Error('目标路径无效、受保护或已存在。');
 const rows=archive.filter(e=>kind!=='delete'||e.name!==path).map(e=>({
  path:kind==='rename'&&e.name===path?target:e.name,method:e.method,data:e.compressed,size:e.size,crc:e.crc
 }));
 if(kind==='add')rows.push({path,method:0,data:empty,size:0,crc:zipCrc32(empty)});
 if(rows.length>NATIVE_ARCHIVE_FILES)throw Error('大型工程文件数量超过 2048。');
 nativeProjectCheck(rows.map(r=>[r.path,empty]),main,engine);
 return writeNativeLargeRows(rows.map(r=>({...r,name:encoder.encode(r.path)})));
}


// Batch append only. File bytes are stored verbatim; existing compressed
// streams are retained. Check all names and declared sizes before reading files.
export function planNativeAttachments(bytes,main,engine,files,prefix=''){
 const archive=inspectNativeLargeZip(bytes),empty=new Uint8Array();
 if(!Array.isArray(files)||!files.length||files.length>NATIVE_ARCHIVE_FILES||
    typeof prefix!=='string'||(prefix!==''&&!dependencyPath(prefix)))throw Error('附件批次或目标目录无效。');
 if(archive.length+files.length>NATIVE_ARCHIVE_FILES)throw Error('大型工程文件数量超过 2048。');
 const known=new Set(archive.map(e=>e.name));
 const paths=[],names=[],totalSize=archive.reduce((n,e)=>n+e.size,0);
 let addedSize=0,zipSize=22+archive.reduce((n,e)=>n+76+2*encoder.encode(e.name).length+e.compressed.length,0);
 for(const file of files){
  if(!file||typeof file.name!=='string'||file.name.includes('/')||!dependencyPath(file.name)||
     !Number.isSafeInteger(file.size)||file.size<0||file.size>64*MiB)throw Error('附件名称或单文件大小无效。');
  const path=prefix?prefix+'/'+file.name:file.name;
  if(!dependencyPath(path)||path.toLowerCase()===NATIVE_MANIFEST.toLowerCase()||known.has(path))throw Error('附件目标路径冲突或受保护：'+path);
  known.add(path);paths.push(path);names.push([path,empty]);
  addedSize+=file.size;zipSize+=76+2*encoder.encode(path).length+file.size;
  if(totalSize+addedSize>100*MiB||zipSize>NATIVE_ARCHIVE_LIMIT)throw Error('附件导入后将超过 100 MiB 解压或 22 MiB ZIP 上限。');
 }
 nativeProjectCheck([...archive.map(e=>[e.name,empty]),...names],main,engine);
 return {paths,addedSize,zipSize};
}
export async function appendNativeAttachments(bytes,main,engine,files,prefix=''){
 const plan=planNativeAttachments(bytes,main,engine,files,prefix);
 const archive=inspectNativeLargeZip(bytes);
 const rows=archive.map(e=>({name:encoder.encode(e.name),method:e.method,data:e.compressed,size:e.size,crc:e.crc}));
 for(let i=0;i<files.length;i++){
  const file=files[i];
  if(typeof file.arrayBuffer!=='function')throw Error('附件无法读取。');
  const data=new Uint8Array(await file.arrayBuffer());
  if(data.length!==file.size)throw Error('附件大小与预检不一致。');
  rows.push({name:encoder.encode(plan.paths[i]),method:0,data,size:data.length,crc:zipCrc32(data)});
 }
 return writeNativeLargeRows(rows);
}


// Explicit opt-in, bounded literal path refactoring. No TeX execution,
// macro expansion, reference resolution or graphics-path inference.
export async function planNativeReferenceMove(bytes,main,engine,from,to){
 const moved=mutateNativeArchive(bytes,main,engine,{kind:'rename',path:from,target:to});
 // Validate supported extensions/path syntax even if no sources match.
 rewriteLiteralPaths('',from,to);
 if(!/\.(?:tex|ltx|pdf|png|jpg|jpeg|eps|svg|bib|bst)$/.test(from))throw Error('该文件扩展名不支持字面引用同步。');
 const archive=inspectNativeLargeZip(bytes),patches=new Map(),details=[];
 let scanned=0,scannedBytes=0,count=0,patchBytes=0;
 for(const e of archive){
  if(!/\.(?:tex|ltx|cls|sty|cfg|def|fd)$/i.test(e.name))continue;
  if(e.size>NATIVE_LARGE_TEXT_LIMIT||scannedBytes+e.size>16*MiB)throw Error('引用扫描超过单文件 1 MiB 或合计 16 MiB：'+e.name);
  const [[,data]]=await extractArchive([e]);
  scanned++;scannedBytes+=data.length;
  let source;
  try{source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data)}
  catch{throw Error('引用扫描遇到非 UTF-8 源码：'+e.name)}
  const result=rewriteLiteralPaths(source,from,to);
  if(!result.count)continue;
  count+=result.count;
  if(count>500)throw Error('引用修改超过 500 处。');
  const content=encoder.encode(result.text);
  patchBytes+=content.length;
  if(content.length>NATIVE_LARGE_TEXT_LIMIT||patchBytes>NATIVE_LARGE_EDIT_LIMIT)throw Error('引用修改超过源码容量上限。');
  patches.set(e.name===from?to:e.name,content);
  const before=source.split(/\r\n|\r|\n/),after=result.text.split(/\r\n|\r|\n/);
  const examples=[];
  for(let i=0;i<before.length&&examples.length<3;i++)if(before[i]!==after[i]){
   const at=before[i].indexOf(from),start=Math.max(0,(at<0?0:at)-60);
   examples.push({line:i+1,before:before[i].slice(start,start+180),after:(after[i]||'').slice(start,start+180)});
  }
  details.push({path:e.name,destination:e.name===from?to:e.name,count:result.count,examples});
 }
 // Rebuild against the moved archive so the edits also apply to a moved
 // source file. The overlay validator preserves all other compressed streams.
 const changed=rebuildNativeArchive(moved,patches);
 return {bytes:changed,count,scanned,scannedBytes,details};
}
