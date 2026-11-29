export const LIMIT=64*1024*1024;
export function pathOf(raw){const p=String(raw).normalize("NFC");if(p.length>240||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f:]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."||/[. ]$/.test(x)||["__proto__","prototype","constructor"].includes(x.toLowerCase())||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))throw Error("不安全的工程路径");return p}
export function validate(files,main){if(!Array.isArray(files)||files.length<1||files.length>512)throw Error("工程文件数须为1至512");let bytes=0;const seen=new Set();for(const f of files){const p=pathOf(f.path);if(p!==f.path||seen.has(p.toLowerCase())||!(f.content instanceof Uint8Array))throw Error("重复路径或无效文件");const key=p.toLowerCase();for(const other of seen)if(key.startsWith(other+"/")||other.startsWith(key+"/"))throw Error("文件与目录路径冲突");seen.add(key);bytes+=f.content.byteLength;if(bytes>LIMIT)throw Error("工程超过64 MiB")}if(!/\.tex$/i.test(main)||!files.some(x=>x.path===main))throw Error("请选择主 .tex 文件");return bytes}
export function pdfOK(r){return r?.success===true&&r.exitCode===0&&r.pdf instanceof Uint8Array&&r.pdf.length>1000&&String.fromCharCode(...r.pdf.subarray(0,5))==="%PDF-"&&String.fromCharCode(...r.pdf.subarray(-2048)).trimEnd().endsWith("%%EOF")}

// 只提取已导入的工程文件，绝不把日志中的外部路径当作可打开文件。
export function diagnostics(log,paths){
  const known=new Map(paths.map(p=>[p.normalize("NFC"),p])),out=[],seen=new Set();
  for(const row of String(log).slice(-150000).split(/\r?\n/)){
    const m=row.match(/^\s*(.+?\.(?:tex|sty|cls|bib|bst|ltx)):(\d+):\s*(.+)$/i);
    if(!m)continue;
    const name=m[1].replace(/^\.\//,"").normalize("NFC"),path=known.get(name),line=Number(m[2]);
    if(!path||!Number.isSafeInteger(line)||line<1||line>1000000)continue;
    const message=m[3].trim().slice(0,300),key=path+":"+line+":"+message;
    if(!message||seen.has(key))continue;
    seen.add(key);out.push({path,line,message});if(out.length>=50)break;
  }
  return out;
}
export function lineRange(source,line){
  const s=String(source);if(!Number.isSafeInteger(line)||line<1)return null;
  let start=0;for(let n=1;n<line;n++){const i=s.indexOf("\n",start);if(i<0)return null;start=i+1;}
  const end=s.indexOf("\n",start);return [start,end<0?s.length:end];
}

// 文件名必须是规范化相对路径；拒绝大小写碰撞和文件/目录前缀冲突。
export function checkNewPath(raw,paths){
  const path=pathOf(raw),key=path.toLowerCase();
  if(!/\.(tex|bib|cls|sty|bst|txt|tikz|csv|md|ltx)$/i.test(path))throw Error("新建文件须为支持的文本类型");
  for(const existing of paths){
    const other=pathOf(existing).toLowerCase();
    if(key===other||key.startsWith(other+"/")||other.startsWith(key+"/"))throw Error("文件路径与现有工程冲突");
  }
  return path;
}
export function editChanged(baseline,current){return baseline!==current;}
