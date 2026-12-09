import {createHash} from 'node:crypto';
import {readFile,lstat,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {INTEGRATED_TOOLS,integratedToolFiles,toolHref} from './rhmath-research-compute.mjs';
import {PLATFORM_REQUIRED_ROUTES,PLATFORM_AUXILIARY_FILES} from './rhmath-platform-registry.mjs';
export const MAX_ASSET=25*1024*1024;
import {latexRuntimeRelease as release,latexRuntimeManifestSha256} from '../src/services/latexRuntime.ts';
export const RHMATH_STATIC_FILES=Object.freeze([
 ...['latex.html','research-compute.html','research-hub.html','rh-unified-search.js','rh-directory-query.js','research-projects.html','research-project-core.mjs','research-project-store.mjs','research-project-ui.mjs'].map(output=>({source:'cloudflare-rh/public/'+output,output})),
 ...integratedToolFiles(),
 ...PLATFORM_AUXILIARY_FILES.map(output=>({source:'cloudflare-rh/public/'+output,output})),
 ...['index.html','style.css'].map(name=>({source:'cloudflare-rh/public/exam-ai/'+name,output:'exam-ai/'+name})),
 ...['index.html','toolbox.js','toolbox-catalog.js','toolbox-navigation.js','toolbox-core.js','toolbox-extra.js','toolbox-regex-worker.js','toolbox-image.js','toolbox-media.js','toolbox-pdf.js','toolbox-pdf-edit.js','toolbox-local-ocr.js','toolbox-language.js','toolbox-video.js','toolbox-education.js','toolbox-life.js','toolbox-file-audit.js','toolbox-yaml-worker.js','toolbox-document-fields.js','toolbox-steg.js','toolbox-region-data.js','region-data.LICENSE','toolbox-food-data.js','food-data.LICENSE','toolbox-postal-data.js','toolbox-geo-ip.js'].map(name=>({source:'cloudflare-rh/public/toolbox/'+name,output:'toolbox/'+name}))
].map(file=>Object.freeze(file)));
// 浏览器模块的唯一打包映射；公开路径、worker 和编译隔离保持不变。
export const RHMATH_BROWSER_MODULES=Object.freeze([
 ['workbench','出版工作台',true,true],
 ['math-console','本机数学计算台',false,false],
 ['math-worker','本机数学计算线程',false,false],
 ['research-console','本机科研工作台',false,false],
 ['research-worker','科研计算线程',false,false],
 ['session','独立编译会话',true,false],
 ['ai-exam','全学科AI组卷',false,true],
 ['project-office','科研项目本机Office报告',false,false]
].map(([id,label,compiler,pdf])=>Object.freeze({
 id,label,entry:'cloudflare-rh/src/'+(id==='ai-exam'?'ai-exam':'latex-'+id)+'.js',output:'static/latex/'+id+'.js',compiler,pdf
})));
export function browserBuildOptions(module,destination){
 return {entryPoints:[module.entry],outfile:destination+'/'+module.output,bundle:true,format:'esm',platform:'browser',target:'es2022',
 ...(module.compiler?{alias:{'blake3-wasm/browser.js':'./src/components/tools/siglumHash.ts'}}:{}),
 ...(module.pdf?{external:['/static/pdf/pdf.mjs']}:{} )};
}
// 第三方资源复制和验收共用清单；保留公开路径、许可证及完整目录。
export const RHMATH_VENDOR_ASSETS=Object.freeze([
 ['katex/dist/katex.min.css','static/latex/katex/katex.min.css',false],
 ['katex/dist/fonts','static/latex/katex/fonts',true],
 ['katex/LICENSE','static/latex/katex/LICENSE',false],
 ['pdfjs-dist/legacy/build/pdf.mjs','static/pdf/pdf.mjs',false],
 ['pdfjs-dist/legacy/build/pdf.worker.min.mjs','static/pdf/pdf.worker.mjs',false],
 ...['cmaps','iccs','standard_fonts','wasm','LICENSE'].map(name=>['pdfjs-dist/'+name,'static/pdf/'+name,name!=='LICENSE'])
].map(([source,output,recursive])=>Object.freeze({source:'node_modules/'+source,output,recursive})));
const required=[...RHMATH_STATIC_FILES.map(f=>f.output),...RHMATH_BROWSER_MODULES.map(m=>m.output),'static/latex/worker.js','static/latex/busytex.js','static/latex/xzwasm.js','static/latex/xzwasm.wasm','static/latex/runtime-status.json',...RHMATH_VENDOR_ASSETS.filter(a=>!a.recursive).map(a=>a.output),'toolbox/pdf-lib.mjs','toolbox/pdf-lib.LICENSE.md','toolbox/markdown.mjs','toolbox/markdown-pro.mjs','toolbox/mdnice-diagram.mjs','toolbox/mdnice-mathjax.js','toolbox/mdnice-mathjax.LICENSE','toolbox/office.mjs','toolbox/ocr.mjs'];
export const OCR_ASSETS=['tesseract.esm.min.js','worker.min.js','worker.LICENSE.txt','tesseract.LICENSE.txt','tesseract-package.LICENSE.md','tesseract-core-lstm.wasm.js','core.LICENSE','eng.traineddata.gz','eng.README.md','chi_sim.traineddata.gz','chi_sim.README.md','opencc.mjs','opencc.LICENSE','pinyin.mjs','pinyin.LICENSE','yaml.mjs','yaml.LICENSE','dbip-country-ipv4-num.csv','dbip-country-ipv6-num.csv','DBIP-LICENSE'];
const dirs=RHMATH_VENDOR_ASSETS.filter(a=>a.recursive).map(a=>a.output);
export async function verifyLatexDist(root){
 const assets=new Map(),checkedDirectories=new Set();
 // lstat on a leaf follows intermediate symlinks; validate every directory below root.
 async function directory(path){
  if(checkedDirectories.has(path))return;
  const stat=await lstat(join(root,path));if(!stat.isDirectory())throw Error('Expected asset directory: '+(path||'.'));
  checkedDirectories.add(path);
 }
 await directory('');
 for(const path of ['static','static/latex','static/latex/katex','static/pdf','toolbox'])await directory(path);
 async function file(path){const stat=await lstat(join(root,path));if(!stat.isFile()||stat.size<1||stat.size>MAX_ASSET)throw Error('Invalid or oversized LaTeX asset: '+path);assets.set(path,stat.size)}
 async function walk(path){await directory(path);const names=await readdir(join(root,path));if(!names.length)throw Error('Empty asset directory: '+path);for(const name of names){const child=path+'/'+name;const entry=await lstat(join(root,child));if(entry.isDirectory())await walk(child);else await file(child)}}
 for(const path of required)await file(path);
 await directory('static/ocr');await file('static/ocr/manifest.json');const ocr=JSON.parse(await readFile(join(root,'static/ocr/manifest.json'),'utf8'));if(ocr.schema!==1||Object.keys(ocr.assets||{}).length!==OCR_ASSETS.length)throw Error('Invalid OCR manifest');for(const name of OCR_ASSETS){const path='static/ocr/'+name;await file(path);const data=await readFile(join(root,path)),m=ocr.assets[name];if(m?.bytes!==data.length||m.sha256!==createHash('sha256').update(data).digest('hex'))throw Error('OCR asset integrity mismatch: '+name)}
 for(const path of dirs)await walk(path);
 const manifest=JSON.parse(await readFile(join(root,'static/latex/runtime-status.json'),'utf8'));
 if(manifest.schema!==1||manifest.release!==release||manifest.upstreamManifestSha256!==latexRuntimeManifestSha256)throw Error('Unexpected TeX runtime manifest');
 if(manifest.upstreamWasmSha256!==null&&(typeof manifest.upstreamWasmSha256!=='string'||!/^[a-f0-9]{64}$/.test(manifest.upstreamWasmSha256)))throw Error('Invalid upstream WASM digest evidence');
 for(const name of ['worker.js','busytex.js','xzwasm.js','xzwasm.wasm']){const path='static/latex/'+name,meta=manifest.assets?.[name],data=await readFile(join(root,path));if(meta?.bytes!==data.length||meta.sha256!==createHash('sha256').update(data).digest('hex'))throw Error('Runtime asset integrity mismatch: '+path)}
 const xz=await readFile(join(root,'static/latex/xzwasm.js'),'utf8'),xzWasm=await readFile(join(root,'static/latex/xzwasm.wasm'));
 const localLiteral=/(['"])\/static\/latex\/xzwasm\.wasm\1/g;
 const xzMatches=[...xz.matchAll(localLiteral)];
 if(manifest.xzTransform?.kind!=='same-origin-wasm-v1'||!/^[a-f0-9]{64}$/.test(manifest.xzTransform.upstreamSha256||'')||xzMatches.length!==1||xz.includes('data:application/wasm;base64,')||!WebAssembly.validate(xzWasm))throw Error('Invalid XZ WASM transformation');
 // Reconstruct the original verified upstream module byte-for-byte. The manifest's
 // source digest is a build-time provenance claim, not an external signature.
 const [literal,quote]=xzMatches[0];
 const original=xz.replace(literal,quote+'data:application/wasm;base64,'+xzWasm.toString('base64')+quote);
 if(createHash('sha256').update(original).digest('hex')!==manifest.xzTransform.upstreamSha256)throw Error('XZ upstream reconstruction digest mismatch');
 const html=await readFile(join(root,'latex.html'),'utf8');if(!html.includes('/static/latex/workbench.js'))throw Error('LaTeX page missing workbench entry');if(!html.includes('/static/latex/katex/katex.min.css'))throw Error('LaTeX page missing KaTeX CSS');if(!html.includes('/static/latex/math-console.js'))throw Error('LaTeX page missing math console entry');if(!html.includes('/static/latex/research-console.js'))throw Error('LaTeX page missing research console entry');
 const hub=await readFile(join(root,'research-hub.html'),'utf8');if(!html.includes('/research-hub.html')||!hub.includes('/research-compute.html#rhResearchConsole'))throw Error('Missing research hub entry');
 const aiExam=await readFile(join(root,'exam-ai/index.html'),'utf8');
 if(!aiExam.includes('src="/static/latex/ai-exam.js"')||!aiExam.includes('href="./style.css"')||!aiExam.includes('href="/research-hub.html"'))throw Error('Invalid AI exam entry');
 for(const route of PLATFORM_REQUIRED_ROUTES)if(!hub.includes('href="'+route+'"'))throw Error('Missing integrated platform route: '+route);
 const collector=await readFile(join(root,'pdf-collector/index.html'),'utf8');
 for(const path of ['/pdf-collector/rhmath-pdf-collector.py','/pdf-collector/START-RHMATH-PDF.cmd','/research-projects.html'])if(!collector.includes('href="'+path+'"'))throw Error('Missing PDF collector route: '+path);
 const media=await readFile(join(root,'toolbox/media.html'),'utf8'),toolbox=await readFile(join(root,'toolbox/index.html'),'utf8'),mediaController=await readFile(join(root,'toolbox/media.js'),'utf8');
 if(!media.includes('src="/toolbox/media.js"')||!media.includes('href="/research-hub.html"')||!toolbox.includes('href="/toolbox/media.html"')||!mediaController.includes("'./media-queue.js'"))throw Error('Invalid media tool entry');
 for(const name of ['media-local','media-subtitles']){
  const page=await readFile(join(root,'toolbox/'+name+'.html'),'utf8');
  if(!page.includes('src="/toolbox/'+name+'.js"')||!toolbox.includes('href="/toolbox/'+name+'.html"')||!media.includes('href="/toolbox/'+name+'.html"'))throw Error('Invalid local media entry: '+name);
 }
 const subtitles=await readFile(join(root,'toolbox/media-subtitles.html'),'utf8');
 if(!subtitles.includes('src="/toolbox/media-timeline.js"'))throw Error('Invalid media timeline entry');
 const mdnice=await readFile(join(root,'toolbox/mdnice.html'),'utf8');
 if(!mdnice.includes('src="/toolbox/mdnice.js"')||!toolbox.includes('href="/toolbox/mdnice.html"'))throw Error('Invalid Markdown Nice entry');
 const hosted=await readFile(join(root,'hosted-ai/index.html'),'utf8');
 if(!hosted.includes('src="./app.mjs"')||!hosted.includes('href="./style.css"')||!hosted.includes('href="/research-hub.html"'))throw Error('Invalid hosted AI entry');
 const projects=await readFile(join(root,'research-projects.html'),'utf8');if(!projects.includes('src="/research-project-ui.mjs"')||!projects.includes('href="/research-hub.html"'))throw Error('Invalid shared project entry');
 const compute=await readFile(join(root,'research-compute.html'),'utf8');if(!compute.includes('id="rhResearchConsole"')||!compute.includes('src="/static/latex/research-console.js"')||compute.includes('src="/static/latex/workbench.js"'))throw Error('Invalid independent research compute entry');
 for(const tool of INTEGRATED_TOOLS){
  const standalone=toolHref(tool,false),target=toolHref(tool),page=await readFile(join(root,standalone.slice(1)),'utf8');
  if(!html.includes(standalone)||!hub.includes('href="'+standalone+'"')||!compute.includes('href="'+standalone+'"')||!tool.scripts.every(name=>page.includes('src="/'+name+'"')))throw Error('Missing research '+tool.kind+' entry');
  if(!hub.includes('href="'+target+'"'))throw Error('Missing registered module route: '+tool.kind);
  const enabled=tool.enabled!==false;
  if(html.includes('id="'+tool.root+'"')!==enabled||html.includes('href="#'+tool.root+'"')!==enabled||tool.scripts.some(name=>html.includes('src="/'+name+'"')!==enabled)||(!enabled&&hub.includes('href="/latex.html#'+tool.root+'"')))throw Error('Invalid embedded module contract: '+tool.kind);
 }
 return {files:assets.size,bytes:[...assets.values()].reduce((a,b)=>a+b,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const result=await verifyLatexDist(resolve(process.argv[2]||'dist-rh'));console.log('LaTeX static asset verification passed:',JSON.stringify(result))}
