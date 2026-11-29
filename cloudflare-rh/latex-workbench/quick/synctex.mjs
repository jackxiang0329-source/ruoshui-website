// Conservative reader for real SyncTeX v1 point records, not the full libsynctex algorithm.
// Coordinates: standard PDF, unit 1, magnification 1000, no extra offsets.
const MAX_TEXT=24*1024*1024,MAX_POINTS=150000,SP_TO_BP=72/72.27/65536;
function normalize(p){return p.replaceAll('\\','/').replace(/\/\.\//g,'/').replace(/^\.\//,'').normalize('NFC')}
export function parseSync(text,paths,main){
 if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('SyncTeX 数据过大');
 if(!/^SyncTeX Version:1\r?$/m.test(text)||!/^Output:pdf\r?$/m.test(text)||!/^Unit:1\r?$/m.test(text)||!/^Magnification:1000\r?$/m.test(text)||!/^X Offset:0\r?$/m.test(text)||!/^Y Offset:0\r?$/m.test(text))throw Error('SyncTeX 坐标格式暂不支持，请下载原始文件使用桌面工具。');
 const known=new Set(paths),inputs=new Map(),points=[],rootCandidates=new Set();
 const rows=text.split(/\r?\n/);
 for(const row of rows){const m=row.match(/^Input:(\d+):(.+)$/);if(!m)continue;const p=normalize(m[2]);if(p===main)rootCandidates.add('');else if(p.endsWith('/'+main)&&!/(?:^|\/)(?:texmf[^/]*|texlive)(?:\/|$)/i.test(p))rootCandidates.add(p.slice(0,-main.length));}
 if(rootCandidates.size!==1)throw Error('无法唯一确认 SyncTeX 工程根目录。');
 const root=[...rootCandidates][0];
 for(const row of rows){const m=row.match(/^Input:(\d+):(.+)$/);if(!m)continue;const p=normalize(m[2]);if(p.split('/').includes('..'))continue;const relative=root&&p.startsWith(root)?p.slice(root.length):p.startsWith('/')?'':p;if(known.has(relative))inputs.set(Number(m[1]),relative)}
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
