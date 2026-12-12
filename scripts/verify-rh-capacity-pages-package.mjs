// A complete Pages candidate is a static build, not an R2 installer or deployment.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyStagedBridge} from './stage-rh-unified-bridge.mjs';
const MAX=25*1024*1024;
const sha=/^[a-f0-9]{64}$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function regular(path,limit=MAX){
 const s=await lstat(path);
 if(!s.isFile()||s.size>limit)throw Error('Invalid Pages file: '+path);
 const hash=createHash('sha256');let bytes=0;
 for await(const part of createReadStream(path)){bytes+=part.length;if(bytes>s.size)throw Error('File changed');hash.update(part)}
 if(bytes!==s.size)throw Error('File changed');
 return {bytes,sha256:hash.digest('hex')};
}
export async function inventoryPages(root){
 const rows={};
 async function walk(dir=''){
  if(!(await lstat(join(root,dir))).isDirectory())throw Error('Invalid Pages directory');
  for(const name of (await readdir(join(root,dir))).sort()){
   if(/[\\\x00-\x1f\x7f]/.test(name))throw Error('Invalid Pages path');
   const path=dir?dir+'/'+name:name;
   if(path==='texlyre/core'||path.startsWith('texlyre/core/'))throw Error('R2 resources must not be packaged into Pages');
   const s=await lstat(join(root,path));
   if(s.isDirectory())await walk(path);
   else {
    if(Object.keys(rows).length>=20000)throw Error('Pages file count limit');
    rows[path]=await regular(join(root,path));
   }
  }
 }
 await walk();return rows;
}
export function verifyPagesContract({release,routes,html},checkout){
 if(release?.revision!==checkout||release.openMathSchema!=='0009'||release.homepage!=='ruoshui-toolbox'||release.rhCollection!=='retired')throw Error('Pages revision mismatch');
 if(routes?.version!==1||!Array.isArray(routes.include)||!routes.include.includes('/texlyre/core/busytex/*')||!routes.include.includes('/api/*')||!Array.isArray(routes.exclude)||routes.exclude.length)throw Error('Pages Worker route missing or excluded');
 const inputs=[...html.matchAll(/<input\b[^>]*\bid="unifiedBusytex"[^>]*>/gi)];
 if(inputs.length!==1||/\schecked(?:\s|=|\/?>)/i.test(inputs[0][0]))throw Error('Preview package must not enable unified engine globally');
}
const fields=(value,names)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===names.length&&names.every(x=>Object.hasOwn(value,x));
const fonts=['FandolSong-Regular','FandolSong-Bold','FandolHei-Regular','FandolHei-Bold','FandolKai-Regular','FandolFang-Regular'];
export function verifyCompletePagesTls(report,checkout,htmlSha256){
 if(!fields(report,['scope','origin','releaseReady','remoteWriteAllowed','complete','siteIdentity','trials'])
 ||report.scope!=='isolated-complete-pages-tls-not-cloudflare'||report.origin!=='https://capacity-fixture.rhmath.pages.dev'
 ||report.releaseReady!==false||report.remoteWriteAllowed!==false||report.complete!==true
 ||!fields(report.siteIdentity,['checkout','htmlSha256'])||report.siteIdentity.checkout!==checkout||report.siteIdentity.htmlSha256!==htmlSha256
 ||!fields(report.trials,['preview-xe','preview-lua','reject-baseline'])
 ||!fields(report.trials['reject-baseline'],['status'])||report.trials['reject-baseline'].status!=='pass')throw Error('Complete Pages TLS identity or scope mismatch');
 for(const [name,engine,width,height] of [['preview-xe','xelatex',1280,900],['preview-lua','lualatex',390,844]]){
  const t=report.trials[name];
  if(!fields(t,['status','pdfBytes','pdfSha256','cancelledBeforeRetry','engine','viewport','elapsedMs','embeddedFonts'])
   ||t.status!=='pass'||t.engine!==engine||t.cancelledBeforeRetry!==false
   ||!fields(t.viewport,['width','height'])||t.viewport.width!==width||t.viewport.height!==height
   ||!Number.isSafeInteger(t.pdfBytes)||t.pdfBytes<=8||t.pdfBytes>256*1024*1024
   ||typeof t.pdfSha256!=='string'||!sha.test(t.pdfSha256)||!Number.isSafeInteger(t.elapsedMs)||t.elapsedMs<1||t.elapsedMs>3600000
   ||!Array.isArray(t.embeddedFonts)||!fonts.every(font=>t.embeddedFonts.includes(font)))throw Error('Complete Pages TLS trial invalid: '+name);
 }
}
export async function verifyPagesPackage(root,handoff,checkout,run,manifestSha,tlsPath){
 if(!/^[a-f0-9]{40}$/.test(checkout)||!/^[1-9][0-9]{0,19}$/.test(run)||!sha.test(manifestSha))throw Error('Expected fixed CI identity');
 const original=await readFile(join(handoff,'handoff.json'));
 if(digest(original)!==manifestSha)throw Error('Handoff identity mismatch');
 const receipt=JSON.parse(original);
 if(receipt.checkout!==checkout||receipt.workflowRun!==run||receipt.scope!=='verified-preview-handoff-not-release'||receipt.releaseReady!==false||receipt.remoteWriteAllowed!==false)throw Error('Handoff scope mismatch');
 const sourceBridge=await verifyStagedBridge(join(handoff,'bridge')),builtBridge=await verifyStagedBridge(join(root,'texlyre/rhmath-bridge'));
 if(JSON.stringify(sourceBridge)!==JSON.stringify(builtBridge))throw Error('Built bridge differs from verified handoff');
 verifyPagesContract({release:JSON.parse(await readFile(join(root,'open-math-release.json'),'utf8')),routes:JSON.parse(await readFile(join(root,'_routes.json'),'utf8')),html:await readFile(join(root,'latex.html'),'utf8')},checkout);
 const files=await inventoryPages(root);
 for(const name of ['index.html','_worker.js','_routes.json','_headers','latex.html','static/latex/workbench.js','texlyre/rhmath-bridge/installation.json','open-math-release.json']){
  if(!files[name]?.bytes)throw Error('Missing required Pages file: '+name);
 }
 for(const [name,meta] of Object.entries(builtBridge.files)){
  const original=receipt.files?.['bridge/'+name],built=files['texlyre/rhmath-bridge/'+name];
  if(!original||original.bytes!==meta.bytes||original.sha256!==meta.sha256||built?.bytes!==meta.bytes||built?.sha256!==meta.sha256)throw Error('Bridge evidence mismatch');
 }
 const tlsIdentity=await regular(tlsPath,131072),tlsRaw=await readFile(tlsPath);
 if(tlsRaw.length!==tlsIdentity.bytes||digest(tlsRaw)!==tlsIdentity.sha256)throw Error('TLS report changed');
 verifyCompletePagesTls(JSON.parse(tlsRaw),checkout,files['latex.html'].sha256);
 return {schema:1,scope:'complete-pages-preview-package-not-release',checkout,workflowRun:run,handoffManifestSha256:manifestSha,tlsReport:{name:'complete-pages-tls.json',...tlsIdentity},
  releaseReady:false,remoteWriteAllowed:false,files,totalBytes:Object.values(files).reduce((n,x)=>n+x.bytes,0)};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==9)throw Error('Usage: verifier <site> <handoff> <checkout> <run> <manifestSha> <complete TLS report> <new inventory>');
 const [root,handoff,checkout,run,manifestSha,tlsPath,out]=process.argv.slice(2);
 const report=await verifyPagesPackage(root,handoff,checkout,run,manifestSha,tlsPath);
 await writeFile(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log('PASS: complete Pages candidate',Object.keys(report.files).length,report.totalBytes,'bytes; no remote writes');
}
