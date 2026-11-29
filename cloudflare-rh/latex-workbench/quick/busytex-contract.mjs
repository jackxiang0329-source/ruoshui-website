// API checked against BusyTeX 1.4.1 source and TeXlyre's locked dependency.
// Combined WASM supports all three drivers; no external package endpoint or shell handlers.
export function runnerOptions(collection,onDownloadProgress){
 if(!['basic','recommended','extra'].includes(collection))throw Error('无效宏包集');
 const base='/texlyre/core/busytex';
 return {busytexBasePath:base,engineMode:'combined',preloadDataPackages:[base+'/texlive-'+collection+'.js'],catalogDataPackages:[],onDownloadProgress};
}
export function compileOptions(snapshot){
 const {biber,bibtex,index}=snapshot.settings;
 return {input:snapshot.input,mainTexPath:snapshot.plan?.engineMain??snapshot.main,additionalFiles:snapshot.additionalFiles,biber,bibtex,makeindex:index,rerun:true,shellEscape:false,shellHandlerScripts:[],verbose:'info'};
}
export function progressText(progress){
 const p=progress?.percent;
 if(typeof p!=='number'||!Number.isFinite(p)||p<0||p>100)return '正在加载编译资源…';
 return '正在加载编译资源：'+Math.floor(p)+'%（当前资源，不代表整个工程）';
}
export function syncArtifact(bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.byteLength)return null;
 const gzip=bytes[0]===31&&bytes[1]===139;
 return {bytes,suffix:gzip?'.synctex.gz':'.synctex',mime:gzip?'application/gzip':'text/plain'};
}
export function standardPage(page){
 return page?.rotate===0&&page?.userUnit===1&&page.view?.[0]===0&&page.view?.[1]===0;
}

// Limit page dimensions and pixel count even for unusually large TeX papers.
export function previewGeometry(width,height,available,zoom,dpr=1){
 if(![width,height,available,zoom,dpr].every(Number.isFinite)||width<=0||height<=0||available<=0||zoom<0.5||zoom>2||dpr<=0)throw Error('无效 PDF 页面尺寸或缩放');
 const cssWidth=Math.max(160,Math.min(1200,available))*zoom;
 const scale=Math.min(3,cssWidth*Math.min(dpr,2)/width,2400/Math.max(width,height),Math.sqrt(4000000/(width*height)));
 return {scale,cssWidth:Math.min(cssWidth,width*scale*2)};
}
export function previewPage(input,total){
 if(!/^\d+$/.test(String(input)))return null;
 const n=Number(input);return Number.isSafeInteger(n)&&n>=1&&n<=total?n:null;
}
export function resultWarnings(log){
 const text=String(log||'').slice(-400000);
 const rules=[
 ['missing-glyph',/Missing character:/i,'存在缺字，请检查中文及数学字体。'],
 ['references',/There were undefined references|Reference .{0,200} undefined/i,'存在未定义交叉引用。'],
 ['citations',/There were undefined citations|Citation .{0,200} undefined/i,'存在未定义文献引用。'],
 ['rerun',/Label\(s\) may have changed|Rerun to get cross-references right|Please \(re\)run Biber/i,'日志包含重新编译提示；请核对最终轮次。'],
 ['layout',/Overfull \\[hv]box/i,'存在超出排版边界的内容。']
 ];
 return rules.filter(([,re])=>re.test(text)).map(([code,,message])=>({code,message}));
}
