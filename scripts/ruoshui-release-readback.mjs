// Production asset readback. No credentials, no mutation, no untrusted redirects.
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isCapacityPreviewOrigin} from '../cloudflare-rh/latex-workbench/quick/unified-runtime-pins.mjs';
export const ORIGIN='https://rhmath.pages.dev';
export const RELEASE_ASSETS=Object.freeze([
 'personal-workspace.html','personal-workspace.css','personal-workspace.mjs',
 'personal-file-refs.mjs','personal-model-profile.mjs','ruoshui-tool-registry.mjs',
 'ruoshui-personal-core.mjs','ruoshui-model-profile.mjs','ruoshui-ai-endpoint.mjs',
 'toolbox/short-links.html','toolbox/short-links.js','toolbox/short-links-core.mjs',
 'toolbox/short-links-qr.mjs','toolbox/short-links-challenge.mjs',
 'toolbox/vendor/qrcode-generator.mjs','toolbox/short-links-review.html',
 'toolbox/short-links-review.mjs','short-link-challenge.html','short-link-challenge.mjs',
 'rh-unified-search.js','research-project-core.mjs','research-project-store.mjs',
 'static/latex/math-worker.js','static/latex/research-worker.js',
 'research-projects.html','research-project-ui.mjs','research-compute.html','research-hub.html','static/latex/math-console.js','static/latex/research-console.js','static/latex/ai-exam.js','static/latex/project-office.js','exam-ai/index.html','exam-ai/style.css'
]);
const redirects=new Set([301,302,303,307,308]);
const maxBytes=8*1024*1024;
// Match the browser's strict MIME checks under the site's global nosniff policy.
const javascriptTypes=new Set(['text/javascript','application/javascript','text/ecmascript','application/ecmascript']);
function validContentType(file,header){
 const type=header?.split(';',1)[0].trim().toLowerCase();
 if(file.endsWith('.html'))return type==='text/html';
 if(file.endsWith('.css'))return type==='text/css';
 if(file.endsWith('.json'))return type==='application/json';
 return /\.m?js$/.test(file)&&javascriptTypes.has(type);
}
async function stop(response){try{await response.body?.cancel()}catch{}}
export async function verifyAsset(file,expected,fetcher=fetch){
 if(!RELEASE_ASSETS.includes(file))throw Error('Invalid release asset input');
 return verifyExactPublicAsset(ORIGIN,file,expected,fetcher);
}
export function isPreviewStaticAsset(file){
 return typeof file==='string'&&(['latex.html','open-math-release.json','static/latex/workbench.js','texlyre/rhmath-bridge/bridge.html','texlyre/rhmath-bridge/installation.json'].includes(file)||/^texlyre\/rhmath-bridge\/assets\/[A-Za-z0-9_-]+\.(?:js|mjs|css)$/.test(file));
}
export async function verifyPreviewStaticAsset(origin,file,expected,fetcher=fetch){
 if(!isCapacityPreviewOrigin(origin)||!isPreviewStaticAsset(file))throw Error('Invalid isolated preview asset input');
 return verifyExactPublicAsset(origin,file,expected,fetcher);
}
async function verifyExactPublicAsset(origin,file,expected,fetcher){
 if(!Buffer.isBuffer(expected)||!expected.length||expected.length>maxBytes)throw Error('Invalid release asset input');
 // Directory entry pages must be verified at the actual user-facing slash route.
 const directoryEntry=file.endsWith('/index.html');
 const original=origin+'/'+(directoryEntry?file.slice(0,-'index.html'.length):file),canonical=!directoryEntry&&file.endsWith('.html')?origin+'/'+file.slice(0,-5):null;
 const signal=AbortSignal.timeout(45000);
 const opts={method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',headers:{'Accept-Encoding':'identity'},signal};
 let url=original,response=await fetcher(url,opts);
 if(response.redirected||(response.url&&response.url!==url)){await stop(response);throw Error('Unexpected asset response identity')}
 if(redirects.has(response.status)){
  const location=response.headers.get('location');await stop(response);
  let next;try{next=location&&new URL(location,url).href}catch{}
  if(!canonical||next!==canonical)throw Error('Unexpected asset redirect');
  url=canonical;response=await fetcher(url,opts);
 }
 if(response.status!==200||response.redirected||(response.url&&response.url!==url)||response.headers.has('content-range')||!response.body){
  await stop(response);throw Error('Unexpected asset response');
 }
 if(!validContentType(file,response.headers.get('content-type'))){await stop(response);throw Error('Unexpected asset content type')}
 if(response.headers.get('x-content-type-options')?.trim().toLowerCase()!=='nosniff'){await stop(response);throw Error('Missing asset nosniff policy')}
 const encoding=response.headers.get('content-encoding');
 if(encoding&&encoding.toLowerCase()!=='identity'){await stop(response);throw Error('Unexpected asset encoding')}
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d{1,9}$/.test(length)||Number(length)!==expected.length)){
  await stop(response);throw Error('Asset length mismatch');
 }
 const reader=response.body.getReader();let offset=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   if(offset+value.byteLength>expected.length||!expected.subarray(offset,offset+value.byteLength).equals(Buffer.from(value)))throw Error('Asset bytes mismatch');
   offset+=value.byteLength;
  }
  if(offset!==expected.length)throw Error('Asset length mismatch');
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 return {file,bytes:offset};
}
export async function verifyAssetWithRetry(file,expected,fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms))){
 for(let attempt=0;attempt<3;attempt++){
  try{return await verifyAsset(file,expected,fetcher)}
  catch(error){if(attempt===2)throw Error('Asset readback failed: '+file);await pause(2000*(attempt+1))}
 }
}
async function main(){
 if(process.argv.length!==2)throw Error('Only fixed dist-rh paths are allowed');
 for(const file of RELEASE_ASSETS){
  const path=resolve('dist-rh',file),size=(await stat(path)).size;
  if(!size||size>maxBytes)throw Error('Invalid local release asset: '+file);
  const result=await verifyAssetWithRetry(file,await readFile(path));
  console.log('PASS exact deployed asset:',result.file,result.bytes);
 }
 console.log('All fixed workspace, short link and flagship assets verified:',RELEASE_ASSETS.length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 main().catch(error=>{console.error(error.message);process.exitCode=1});
}
