// API checked against BusyTeX 1.4.1 source and TeXlyre's locked dependency.
// Combined WASM supports all three drivers; no external package endpoint or shell handlers.
export function runnerOptions(collection,onDownloadProgress){
 if(!['basic','recommended','extra'].includes(collection))throw Error('无效宏包集');
 const base='/texlyre/core/busytex';
 return {busytexBasePath:base,engineMode:'combined',preloadDataPackages:[base+'/texlive-'+collection+'.js'],catalogDataPackages:[],onDownloadProgress};
}
export function compileOptions(snapshot){
 const {biber,bibtex,index}=snapshot.settings;
 return {input:snapshot.input,mainTexPath:snapshot.main,additionalFiles:snapshot.additionalFiles,biber,bibtex,makeindex:index,rerun:true,shellEscape:false,shellHandlerScripts:[],verbose:'info'};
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
