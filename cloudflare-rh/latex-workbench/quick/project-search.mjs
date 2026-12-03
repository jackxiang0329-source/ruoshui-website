// Bounded, local-only literal search across the current TeX project.
// The active editor buffer wins over its last saved byte snapshot.
export const PROJECT_SEARCH_MAX_FILE_BYTES = 1024 * 1024;
export const PROJECT_SEARCH_MAX_TOTAL_BYTES = 16 * 1024 * 1024;
export const PROJECT_SEARCH_MAX_RESULTS = 500;
const TEXT_EXTENSIONS = new Set(["tex","ltx","cls","sty","bib","bst","tikz","txt","md","csv","cfg","def","clo","ldf","bbx","cbx","lbx","dbx","fd","json"]);
export function isProjectTextPath(path) {
  return typeof path === "string" && /\.[^.\/]+$/.test(path) && TEXT_EXTENSIONS.has(path.slice(path.lastIndexOf(".")+1).toLowerCase());
}
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal: true});

export function searchProject(files, activePath, activeText, rawQuery) {
  if (!(files instanceof Map)) throw Error("工程搜索数据无效");
  const query = String(rawQuery ?? "").trim();
  if (!query || query.length > 120 || [...query].some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) {
    throw Error("请输入 1—120 个不含换行或控制字符的搜索内容");
  }

  const results = [];
  let scannedFiles = 0, scannedBytes = 0, skippedFiles = 0, truncated = false;
  const rows = [...files].sort(([a], [b]) => a.localeCompare(b));

  for (const [path, bytes] of rows) {
    if (!isProjectTextPath(path)) continue;
    let source, size;
    if (path === activePath) {
      source = String(activeText ?? "");
      if (source.length > PROJECT_SEARCH_MAX_FILE_BYTES) { skippedFiles++; continue; }
      size = encoder.encode(source).byteLength;
    } else {
      if (!(bytes instanceof Uint8Array)) { skippedFiles++; continue; }
      size = bytes.byteLength;
      if (size > PROJECT_SEARCH_MAX_FILE_BYTES || scannedBytes + size > PROJECT_SEARCH_MAX_TOTAL_BYTES) {
        skippedFiles++;
        continue;
      }
      try { source = decoder.decode(bytes); }
      catch { skippedFiles++; continue; }
    }
    if (size > PROJECT_SEARCH_MAX_FILE_BYTES || scannedBytes + size > PROJECT_SEARCH_MAX_TOTAL_BYTES) {
      skippedFiles++;
      continue;
    }
    scannedBytes += size;
    scannedFiles++;

    let lineNumber = 1, lineStart = 0;
    while (lineStart <= source.length) {
      // Preserve original byte-decoded string offsets, but match textarea line numbering.
      const breaks = /\r\n|\r|\n/g;
      breaks.lastIndex = lineStart;
      const newline = breaks.exec(source);
      const lineEnd = newline ? newline.index : source.length;
      const line = source.slice(lineStart, lineEnd);
      let position = 0;
      while ((position = line.indexOf(query, position)) !== -1) {
        if (results.length >= PROJECT_SEARCH_MAX_RESULTS) {
          truncated = true;
          break;
        }
        const start = Math.max(0, position - 56);
        const end = Math.min(line.length, position + query.length + 96);
        results.push({
          path,
          line: lineNumber,
          column: position + 1,
          offset: lineStart + position,
          matchLength: query.length,
          match: query,
          excerpt: (start ? "…" : "") + line.slice(start, end) + (end < line.length ? "…" : "")
        });
        position += Math.max(1, query.length);
      }
      if (truncated || !newline) break;
      lineStart = breaks.lastIndex;
      lineNumber++;
    }
    if (truncated) break;
  }

  return {results, scannedFiles, scannedBytes, skippedFiles, truncated};
}

// 使用与搜索相同的字面匹配规则。先完成全量检查，再返回独立的修改方案。
// 不接受部分结果：只要存在跳过或截断的文件，便拒绝整次替换。
export function planProjectReplacement(files,rawQuery,rawReplacement){
  const query=String(rawQuery??"").trim(),replacement=String(rawReplacement??"");
  if(replacement.length>240||/[\x00-\x1f\x7f]/.test(replacement))throw Error("替换内容最多 240 字符，不含换行或控制字符");
  const found=searchProject(files,"","",query);
  if(found.skippedFiles||found.truncated)throw Error("工程搜索有跳过文件或超过 500 处；为防止部分替换，请缩小搜索范围或处理文件编码和大小后重试");
  const changes=new Map();
  if(query===replacement||!found.results.length)return {changes,count:0};
  const counts=new Map();
  for(const hit of found.results)counts.set(hit.path,(counts.get(hit.path)||0)+1);
  for(const [path,count] of counts){
    const original=files.get(path),source=decoder.decode(original);
    const parts=source.split(query);
    if(parts.length-1!==count)throw Error("搜索和替换匹配数量不一致");
    // 保留 UTF-8 BOM、CRLF、CR 与 LF；替换字符串中的 $& 等不作特殊解释。
    const bom=original.length>=3&&original[0]===239&&original[1]===187&&original[2]===191;
    const next=encoder.encode((bom?"\uFEFF":"")+parts.join(replacement));
    if(next.byteLength>PROJECT_SEARCH_MAX_FILE_BYTES)throw Error("替换后的文件超过 1 MiB："+path);
    changes.set(path,next);
  }
  return {changes,count:found.results.length};
}

// Original UTF-16 offsets; CRLF, lone CR and LF are each one logical newline.
export function lineRange(source,line){
 const s=String(source);if(!Number.isSafeInteger(line)||line<1)return null;
 const breaks=/\r\n|\r|\n/g;let start=0;
 for(let n=1;n<line;n++){if(!breaks.exec(s))return null;start=breaks.lastIndex;}
 const next=breaks.exec(s);return [start,next?next.index:s.length];
}

// A verbatim/comment block is opaque until a standalone closing delimiter.
// An example containing an embedded \end{...} must not expose subsequent code.
const opaqueNames=new Set(['verbatim','verbatim*','Verbatim','lstlisting','minted','comment']);
export function isOpaqueEnvironment(name){return opaqueNames.has(name)}
export function opaqueEndLine(row,environment){
 return row.trim()==='\\end{'+environment+'}';
}
export function opaqueBlockEnd(source,offset,environment){
 const lines=/[^\r\n]*(?:\r\n|\r|\n|$)/g;
 lines.lastIndex=offset;
 // The opening line may contain literal examples; only later lines can close.
 const opening=lines.exec(source);
 if(!opening||!opening[0].length)return source.length;
 for(let m;(m=lines.exec(source))&&m[0].length;){
  if(opaqueEndLine(m[0],environment))return lines.lastIndex;
 }
 return source.length;
}

// Shared static TeX source scanning; no macro expansion or execution.
export function visibleTex(source){
 let opaque='',out=[];
 for(const row of String(source).split(/\r\n|\r|\n/)){
  if(opaque){if(opaqueEndLine(row,opaque))opaque='';continue}
  let line='';
  for(let i=0;i<row.length;i++){
   const c=row[i];if(c==='%')break;
   if(c==='\\'){
    const v=row.slice(i).match(/^\\verb\*?([^A-Za-z\s])/);
    if(v){const end=row.indexOf(v[1],i+v[0].length);if(end<0)break;i=end;line+=' ';continue}
    line+=c;if(i+1<row.length)line+=row[++i];continue;
   }
   line+=c;
  }
  const env=[...line.replace(/\\\\/g,'  ').matchAll(/\\begin\s*\{([A-Za-z][A-Za-z0-9*@-]*)\}/g)].find(m=>isOpaqueEnvironment(m[1]));
  if(env){out.push(line.slice(0,env.index));opaque=env[1];continue}
  out.push(line);
 }
 return out.join('\n');
}

export function declaredEngine(source){
 const lines=String(source).replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).slice(0,40);
 for(const row of lines){
  if(row.trim()&&!row.trimStart().startsWith('%'))break;
  const m=row.match(/^\s*%\s*!\s*tex\s+program\s*=\s*(pdf|xe|lua)latex\b/i);
  if(m)return m[1].toLowerCase()+'latex';
 }
 return null;
}

export function activeTex(source){return visibleTex(source).replace(/\\\\/g,'  ')}

export function* literalReferences(visible){
 const pattern=/\\(input|include|subfile|usepackage|RequirePackageWithOptions|RequirePackage|documentclass|LoadClassWithOptions|LoadClass|bibliography|addbibresource|bibliographystyle|includegraphics)(?![A-Za-z@])\*?\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}|\\(input)\s+([^\s\\{}%#"']+)(?=\s|$)/g;
 const listCommands=new Set(['usepackage','RequirePackage','RequirePackageWithOptions','bibliography']);
 for(const m of visible.matchAll(pattern)){
  const command=m[1]||m[3],argument=m[2]||m[4];
  for(const raw of listCommands.has(command)?argument.split(','):[argument]){
   const name=raw.trim().replace(/^(?:\.\/)+/,'');
   if(!name||/[\\#{}:*?%"'\x00-\x1f\x7f]/.test(name)||name.startsWith('/')||name.split('/').some(x=>!x||x==='..'||x==='.'))continue;
   yield {command,name};
  }
 }
}

const SOURCE_EXT={input:'.tex',include:'.tex',subfile:'.tex',documentclass:'.cls',LoadClass:'.cls',LoadClassWithOptions:'.cls',usepackage:'.sty',RequirePackage:'.sty',RequirePackageWithOptions:'.sty'};


export function sourceReferenceCandidates(command,name){
 const suffix=SOURCE_EXT[command];if(!suffix)return [];
 const path=name.normalize('NFC');
 if(path.endsWith(suffix))return [path];
 return suffix==='.tex'?[path,path+suffix]:[path+suffix];
}

// Logical line of a UTF-16 caret; a CRLF pair is one newline and an offset
// inside that pair still belongs to the preceding line.
export function sourceLineAt(text,offset){
 if(typeof text!=='string'||!Number.isSafeInteger(offset)||offset<0||offset>text.length)return null;
 const breaks=/\r\n|\r|\n/g;let line=1;
 while(breaks.exec(text)){if(breaks.lastIndex>offset)break;line++}
 return line;
}
