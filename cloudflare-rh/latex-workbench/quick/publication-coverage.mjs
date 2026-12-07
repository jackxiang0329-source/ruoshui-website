export const requiredPublicationFiles=Object.freeze([
 'article.cls','ctexbook.cls','ctexart.cls','fontspec.sty','xeCJK.sty','luatexja.sty',
 'biblatex.sty','makeidx.sty','busytex-fontindex.txt',
 'FandolSong-Regular.otf','FandolSong-Bold.otf','FandolHei-Regular.otf',
 'FandolHei-Bold.otf','FandolKai-Regular.otf','FandolFang-Regular.otf',
 'elegantbook.cls','elegantnote.cls','elegantpaper.cls'
]);

// Only same-origin build metadata, never project data or runtime execution proof.
export const PUBLICATION_COVERAGE_PATH='/texlyre/core/busytex/rhmath-runtime-provenance.json';
export const MAX_COVERAGE_BYTES=16384;
const collections=['basic','recommended','extra'];
export function publicationCoverage(manifest){
 if(manifest?.schema!==1||manifest.kind!=='texlyre-busytex'||manifest.release!=='assets-v1.4.1'||
    !/^[a-f0-9]{64}$/.test(manifest.upstreamArchiveSha256||'')||
    !manifest.publicationInventory||Object.keys(manifest.publicationInventory).length!==collections.length)
  throw Error('预置资源审计版本或格式不兼容');
 const result={};
 for(const key of collections){
  const row=manifest.publicationInventory[key];
  if(row?.status==='unavailable'){result[key]=null;continue}
  if(row?.status!=='listed'||!Number.isSafeInteger(row.files)||row.files<1||row.files>200000||
     !row.coverage||Object.keys(row.coverage).length!==requiredPublicationFiles.length||
     !requiredPublicationFiles.every(name=>Object.hasOwn(row.coverage,name)&&Number.isSafeInteger(row.coverage[name])&&row.coverage[name]>=0&&row.coverage[name]<=row.files))
   throw Error('预置资源审计记录不完整');
  const missing=requiredPublicationFiles.filter(name=>row.coverage[name]===0);
  if(!Array.isArray(row.missing)||row.missing.length!==missing.length||new Set(row.missing).size!==missing.length||
     !missing.every(name=>row.missing.includes(name))||
     requiredPublicationFiles.reduce((sum,name)=>sum+row.coverage[name],0)>row.files)
   throw Error('预置资源缺口记录不一致');
  result[key]={files:row.files,covered:requiredPublicationFiles.length-missing.length,missing};
 }
 return result;
}
export async function loadPublicationCoverage(fetcher,signal){
 const response=await fetcher(PUBLICATION_COVERAGE_PATH,{cache:'no-store',credentials:'omit',redirect:'error',signal});
 if(response.status!==200||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type')||'')||!response.body)
  throw Error('无法读取预置资源审计');
 const reader=response.body.getReader();
 let total=0;const chunks=[];
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   if(!(value instanceof Uint8Array)||!value.length)throw Error('无效审计响应');
   total+=value.byteLength;if(total>MAX_COVERAGE_BYTES)throw Error('预置资源审计超出大小限制');
   chunks.push(value);
  }
 }finally{try{await reader.cancel()}finally{reader.releaseLock()}}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 return publicationCoverage(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}
export function coverageText(record,collection){
 if(!collections.includes(collection)||!record?.[collection])return '当前宏包集的静态覆盖不可核验；不推断资源缺失或编译能力。';
 const row=record[collection];
 return '当前预置宏包集：'+row.covered+'/'+requiredPublicationFiles.length+' 项重点资源有非空条目（共 '+row.files+' 条文件记录）。'+
  (row.missing.length?'未列出：'+row.missing.join('、')+'。':'重点清单无缺项。')+
  '仅静态元数据，不代表实际可编译，也不包括工程附件或同源按需资源。';
}
