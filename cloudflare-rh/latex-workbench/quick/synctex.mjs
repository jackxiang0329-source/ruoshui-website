// Conservative reader for real SyncTeX v1 point records, not the full libsynctex algorithm.
// Coordinates: standard PDF and explicitly admitted browser XeLaTeX XDV profile.
const MAX_TEXT=24*1024*1024,MAX_POINTS=150000,SP_TO_BP=72/72.27/65536;
function normalize(p){return p.replaceAll('\\','/').replace(/\/\.\//g,'/').replace(/^\.\//,'').normalize('NFC')}
// Native latexmk runs in the main file's parent, while browser engines may
// use the project root. The caller must select the known compilation scope.
function relativeInProject(path,prefix){
 if(path.startsWith('/')||/^[A-Za-z]:/.test(path))return null;
 const parts=prefix?prefix.split('/'):[]; 
 for(const part of path.split('/')){
  if(!part||part==='.')continue;
  if(part==='..'){if(!parts.length)return null;parts.pop()}
  else parts.push(part);
 }
 return parts.join('/');
}
export function parseSync(text,paths,main,scope='project',profile='pdf'){
 if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('SyncTeX 数据过大');
 const standard=/^SyncTeX Version:1\r?$/m.test(text)&&/^Unit:1\r?$/m.test(text)&&/^Magnification:1000\r?$/m.test(text);
 const pdf=standard&&/^Output:pdf\r?$/m.test(text)&&/^X Offset:0\r?$/m.test(text)&&/^Y Offset:0\r?$/m.test(text);
 // Only the browser XeLaTeX -> xdvipdfmx profile measured against the actual
 // PDF fixture is admitted here. Native XDV, arbitrary offsets and post-scriptum
 // coordinate overrides remain unsupported.
 const headerEnd=text.search(/^Content:\r?$/m);
 const header=headerEnd<0?'':text.slice(0,headerEnd);
 const exact=(key,value)=>{
  const matches=[...text.matchAll(new RegExp('^'+key+':([^\\r\\n]*)\\r?
 const known=new Set(paths),inputs=new Map(),points=[],absoluteRoots=new Set(),tags=new Map();
 if(!known.has(main)||!['project','main'].includes(scope))throw Error('SyncTeX 工程主文件或编译范围无效。');
 const prefix=scope==='main'&&main.includes('/')?main.slice(0,main.lastIndexOf('/')):'';
 const rows=text.split(/\r?\n/);
 let relativeMain=false;
 for(const row of rows){
  const m=row.match(/^Input:(\d+):(.+)$/);if(!m)continue;
  const id=Number(m[1]),p=normalize(m[2]);
  if(!Number.isSafeInteger(id)||id<1)continue;
  if(tags.has(id)&&tags.get(id)!==p)throw Error('SyncTeX 输入编号对应多个路径。');
  tags.set(id,p);
  if(!p.startsWith('/')){
   if(relativeInProject(p,prefix)===main)relativeMain=true;
   continue;
  }
  if(!p.split('/').includes('..')&&p.endsWith('/'+main)&&!/(?:^|\/)(?:texmf[^/]*|texlive)(?:\/|$)/i.test(p))absoluteRoots.add(p.slice(0,-main.length));
 }
 if(absoluteRoots.size>1||(!relativeMain&&!absoluteRoots.size))throw Error('无法唯一确认 SyncTeX 工程根目录。');
 const root=[...absoluteRoots][0];
 for(const [id,p] of tags){
  let relative=null;
  if(p.startsWith('/')){
   if(root&&p.startsWith(root))relative=relativeInProject(p.slice(root.length),'');
  }else relative=relativeInProject(p,prefix);
  if(relative!==null&&known.has(relative))inputs.set(id,relative);
 }
 let page=0;
 for(const row of rows){
  const open=row.match(/^\{(\d+)$/);if(open){page=Number(open[1]);continue}
  if(/^\}\d+$/.test(row)){page=0;continue}
  if(!page||page>100000)continue;
  // Point-like records only; full box matching and macro expansion are intentionally omitted.
  const m=row.match(/^([xgh])(\d+),(\d+)(?:,\d+)?:([-+]?\d+),([-+]?\d+)(?::|$)/);
  if(!m)continue;
  const path=inputs.get(Number(m[2])),line=Number(m[3]),x=(Number(m[4])+offset)*SP_TO_BP,y=(Number(m[5])+offset)*SP_TO_BP;
  if(!path||line<1||line>1000000||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>20000||y>20000)continue;
  if(points.length>=MAX_POINTS)throw Error('SyncTeX 定位记录过多，请下载原始文件。');
  points.push({path,line,page,x,y,kind:m[1]});
 }
 if(!points.length)throw Error('未找到项目源码对应的 SyncTeX 点记录。');
 return points;
}
export async function decodeSync(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_TEXT)throw Error('SyncTeX 文件过大或类型无效。');
 if(bytes[0]!==31||bytes[1]!==139)return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let total=0;
 try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>MAX_TEXT){await reader.cancel();throw Error('SyncTeX 解压超过 24 MiB。')}chunks.push(r.value)}}finally{reader.releaseLock()}
 const out=new Uint8Array(total);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(out);
}
export function forwardPoint(points,path,line){
 const found=points.filter(p=>p.path===path&&p.line===line);
 return found.find(p=>p.kind==='x')||found.find(p=>p.kind==='g')||found[0]||null;
}
export function reversePoint(points,page,x,y,maxDistance=26){
 let best=null,dist=maxDistance**2;
 for(const p of points){if(p.page!==page)continue;const score=(p.x-x)**2+4*(p.y-y)**2;if(score<dist){best=p;dist=score}}
 return best;
}


// Build once per verified PDF snapshot. Keep the original exact-line
// preference and weighted reverse distance, including first-record ties.
// Spatial buckets avoid scanning unrelated pages or the whole current page.
const SYNC_CELL=32;
export function createSyncIndex(points){
 if(!Array.isArray(points)||points.length>MAX_POINTS)throw Error('SyncTeX 索引记录超限或无效。');
 const files=new Map(),pages=new Map(),byLine=new Map();
 const priority=p=>p.kind==='x'?2:p.kind==='g'?1:0;
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(!p||typeof p.path!=='string'||!Number.isSafeInteger(p.line)||p.line<1||
     !Number.isSafeInteger(p.page)||p.page<1||!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('SyncTeX 索引记录无效。');
  let lines=files.get(p.path);if(!lines)files.set(p.path,lines=new Map());
  const previous=lines.get(p.line);
  if(!previous||priority(p)>priority(previous))lines.set(p.line,p);
  // Preserve one representative per page, using the same priority and tie
  // rule as exact forward(). A repeated line may occur on several pages.
  let source=byLine.get(p.path);if(!source)byLine.set(p.path,source=new Map());
  let hits=source.get(p.line);if(!hits)source.set(p.line,hits=new Map());
  const onPage=hits.get(p.page);
  if(!onPage||priority(p)>priority(onPage))hits.set(p.page,p);
  let bucket=pages.get(p.page);if(!bucket)pages.set(p.page,bucket={all:[],cells:new Map()});
  const entry={p,i},key=Math.floor(p.x/SYNC_CELL)+','+Math.floor(p.y/SYNC_CELL);
  bucket.all.push(entry);
  let cell=bucket.cells.get(key);if(!cell)bucket.cells.set(key,cell=[]);
  cell.push(entry);
 }
 function forward(path,line){return files.get(path)?.get(line)??null}
 function forwardPages(path,line){
  const hits=byLine.get(path)?.get(line);if(!hits)return [];
  const first=forward(path,line),rest=[...hits.values()].filter(p=>p!==first).sort((a,b)=>a.page-b.page);
  return [first,...rest];
 }
 function reverse(page,x,y,maxDistance=26){
  const bucket=pages.get(page),radius=Math.abs(maxDistance);
  if(!bucket||!Number.isFinite(x)||!Number.isFinite(y)||Number.isNaN(radius)||radius===0)return null;
  const limit=radius**2;
  let best=null,ordinal=Infinity,dist=limit;
  function visit(entries){
   if(!entries)return;
   for(const {p,i} of entries){
    const score=(p.x-x)**2+4*(p.y-y)**2;
    if(score<dist||score===dist&&score<limit&&i<ordinal){best=p;dist=score;ordinal=i}
   }
  }
  const minX=Math.floor((x-radius)/SYNC_CELL),maxX=Math.floor((x+radius)/SYNC_CELL),
        minY=Math.floor((y-radius/2)/SYNC_CELL),maxY=Math.floor((y+radius/2)/SYNC_CELL);
  // Bound iteration even for unusually large query radii or coordinates.
  if(![minX,maxX,minY,maxY].every(Number.isSafeInteger)||
     (maxX-minX+1)*(maxY-minY+1)>64)visit(bucket.all);
  else for(let gx=minX;gx<=maxX;gx++)for(let gy=minY;gy<=maxY;gy++)visit(bucket.cells.get(gx+','+gy));
  return best;
 }
 return {forward,forwardPages,reverse,size:points.length,fileCount:files.size,pageCount:pages.size};
}


// Cycle only an identical source selection, and never jump to a page
// outside the current PDF. The original preferred point remains first.
export function nextForwardHit(index,path,line,previous,pageCount){
 if(!Number.isSafeInteger(pageCount)||pageCount<1||!index)return null;
 const hits=index.forwardPages(path,line).filter(p=>p.page<=pageCount);
 if(!hits.length)return null;
 const prior=previous?.path===path&&previous?.line===line?hits.findIndex(p=>p.page===previous.page):-1;
 const ordinal=(prior+1)%hits.length;
 return {point:hits[ordinal],ordinal:ordinal+1,total:hits.length};
}
,'gm'))];
  return matches.length===1&&matches[0].index<header.length&&matches[0][1]===value;
 };
 const xdv=!pdf&&profile==='browser-xe'&&scope==='project'&&headerEnd>=0&&
  exact('SyncTeX Version','1')&&exact('Output','xdv')&&exact('Unit','1')&&exact('Magnification','1000')&&
  exact('X Offset','4736287')&&exact('Y Offset','4736287');
 if(!pdf&&!xdv)throw Error('SyncTeX 坐标格式暂不支持，请下载原始文件使用桌面工具。');
 const offset=xdv?4736287:0;
 const known=new Set(paths),inputs=new Map(),points=[],absoluteRoots=new Set(),tags=new Map();
 if(!known.has(main)||!['project','main'].includes(scope))throw Error('SyncTeX 工程主文件或编译范围无效。');
 const prefix=scope==='main'&&main.includes('/')?main.slice(0,main.lastIndexOf('/')):'';
 const rows=text.split(/\r?\n/);
 let relativeMain=false;
 for(const row of rows){
  const m=row.match(/^Input:(\d+):(.+)$/);if(!m)continue;
  const id=Number(m[1]),p=normalize(m[2]);
  if(!Number.isSafeInteger(id)||id<1)continue;
  if(tags.has(id)&&tags.get(id)!==p)throw Error('SyncTeX 输入编号对应多个路径。');
  tags.set(id,p);
  if(!p.startsWith('/')){
   if(relativeInProject(p,prefix)===main)relativeMain=true;
   continue;
  }
  if(!p.split('/').includes('..')&&p.endsWith('/'+main)&&!/(?:^|\/)(?:texmf[^/]*|texlive)(?:\/|$)/i.test(p))absoluteRoots.add(p.slice(0,-main.length));
 }
 if(absoluteRoots.size>1||(!relativeMain&&!absoluteRoots.size))throw Error('无法唯一确认 SyncTeX 工程根目录。');
 const root=[...absoluteRoots][0];
 for(const [id,p] of tags){
  let relative=null;
  if(p.startsWith('/')){
   if(root&&p.startsWith(root))relative=relativeInProject(p.slice(root.length),'');
  }else relative=relativeInProject(p,prefix);
  if(relative!==null&&known.has(relative))inputs.set(id,relative);
 }
 let page=0;
 for(const row of rows){
  const open=row.match(/^\{(\d+)$/);if(open){page=Number(open[1]);continue}
  if(/^\}\d+$/.test(row)){page=0;continue}
  if(!page||page>100000)continue;
  // Point-like records only; full box matching and macro expansion are intentionally omitted.
  const m=row.match(/^([xgh])(\d+),(\d+)(?:,\d+)?:([-+]?\d+),([-+]?\d+)(?::|$)/);
  if(!m)continue;
  const path=inputs.get(Number(m[2])),line=Number(m[3]),x=Number(m[4])*SP_TO_BP,y=Number(m[5])*SP_TO_BP;
  if(!path||line<1||line>1000000||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>20000||y>20000)continue;
  if(points.length>=MAX_POINTS)throw Error('SyncTeX 定位记录过多，请下载原始文件。');
  points.push({path,line,page,x,y,kind:m[1]});
 }
 if(!points.length)throw Error('未找到项目源码对应的 SyncTeX 点记录。');
 return points;
}
export async function decodeSync(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_TEXT)throw Error('SyncTeX 文件过大或类型无效。');
 if(bytes[0]!==31||bytes[1]!==139)return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let total=0;
 try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>MAX_TEXT){await reader.cancel();throw Error('SyncTeX 解压超过 24 MiB。')}chunks.push(r.value)}}finally{reader.releaseLock()}
 const out=new Uint8Array(total);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength}
 return new TextDecoder('utf-8',{fatal:true}).decode(out);
}
export function forwardPoint(points,path,line){
 const found=points.filter(p=>p.path===path&&p.line===line);
 return found.find(p=>p.kind==='x')||found.find(p=>p.kind==='g')||found[0]||null;
}
export function reversePoint(points,page,x,y,maxDistance=26){
 let best=null,dist=maxDistance**2;
 for(const p of points){if(p.page!==page)continue;const score=(p.x-x)**2+4*(p.y-y)**2;if(score<dist){best=p;dist=score}}
 return best;
}


// Build once per verified PDF snapshot. Keep the original exact-line
// preference and weighted reverse distance, including first-record ties.
// Spatial buckets avoid scanning unrelated pages or the whole current page.
const SYNC_CELL=32;
export function createSyncIndex(points){
 if(!Array.isArray(points)||points.length>MAX_POINTS)throw Error('SyncTeX 索引记录超限或无效。');
 const files=new Map(),pages=new Map(),byLine=new Map();
 const priority=p=>p.kind==='x'?2:p.kind==='g'?1:0;
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(!p||typeof p.path!=='string'||!Number.isSafeInteger(p.line)||p.line<1||
     !Number.isSafeInteger(p.page)||p.page<1||!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('SyncTeX 索引记录无效。');
  let lines=files.get(p.path);if(!lines)files.set(p.path,lines=new Map());
  const previous=lines.get(p.line);
  if(!previous||priority(p)>priority(previous))lines.set(p.line,p);
  // Preserve one representative per page, using the same priority and tie
  // rule as exact forward(). A repeated line may occur on several pages.
  let source=byLine.get(p.path);if(!source)byLine.set(p.path,source=new Map());
  let hits=source.get(p.line);if(!hits)source.set(p.line,hits=new Map());
  const onPage=hits.get(p.page);
  if(!onPage||priority(p)>priority(onPage))hits.set(p.page,p);
  let bucket=pages.get(p.page);if(!bucket)pages.set(p.page,bucket={all:[],cells:new Map()});
  const entry={p,i},key=Math.floor(p.x/SYNC_CELL)+','+Math.floor(p.y/SYNC_CELL);
  bucket.all.push(entry);
  let cell=bucket.cells.get(key);if(!cell)bucket.cells.set(key,cell=[]);
  cell.push(entry);
 }
 function forward(path,line){return files.get(path)?.get(line)??null}
 function forwardPages(path,line){
  const hits=byLine.get(path)?.get(line);if(!hits)return [];
  const first=forward(path,line),rest=[...hits.values()].filter(p=>p!==first).sort((a,b)=>a.page-b.page);
  return [first,...rest];
 }
 function reverse(page,x,y,maxDistance=26){
  const bucket=pages.get(page),radius=Math.abs(maxDistance);
  if(!bucket||!Number.isFinite(x)||!Number.isFinite(y)||Number.isNaN(radius)||radius===0)return null;
  const limit=radius**2;
  let best=null,ordinal=Infinity,dist=limit;
  function visit(entries){
   if(!entries)return;
   for(const {p,i} of entries){
    const score=(p.x-x)**2+4*(p.y-y)**2;
    if(score<dist||score===dist&&score<limit&&i<ordinal){best=p;dist=score;ordinal=i}
   }
  }
  const minX=Math.floor((x-radius)/SYNC_CELL),maxX=Math.floor((x+radius)/SYNC_CELL),
        minY=Math.floor((y-radius/2)/SYNC_CELL),maxY=Math.floor((y+radius/2)/SYNC_CELL);
  // Bound iteration even for unusually large query radii or coordinates.
  if(![minX,maxX,minY,maxY].every(Number.isSafeInteger)||
     (maxX-minX+1)*(maxY-minY+1)>64)visit(bucket.all);
  else for(let gx=minX;gx<=maxX;gx++)for(let gy=minY;gy<=maxY;gy++)visit(bucket.cells.get(gx+','+gy));
  return best;
 }
 return {forward,forwardPages,reverse,size:points.length,fileCount:files.size,pageCount:pages.size};
}


// Cycle only an identical source selection, and never jump to a page
// outside the current PDF. The original preferred point remains first.
export function nextForwardHit(index,path,line,previous,pageCount){
 if(!Number.isSafeInteger(pageCount)||pageCount<1||!index)return null;
 const hits=index.forwardPages(path,line).filter(p=>p.page<=pageCount);
 if(!hits.length)return null;
 const prior=previous?.path===path&&previous?.line===line?hits.findIndex(p=>p.page===previous.page):-1;
 const ordinal=(prior+1)%hits.length;
 return {point:hits[ordinal],ordinal:ordinal+1,total:hits.length};
}
