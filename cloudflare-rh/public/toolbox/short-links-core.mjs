export function ownSlug(input,origin){
 const s=input.trim();if(/^[A-Za-z0-9_-]{3,40}$/.test(s))return s;
 const u=new URL(s);if(u.origin!==origin||u.username||u.password||u.search||u.hash||!/^\/s\/[A-Za-z0-9_-]{3,40}$/.test(u.pathname))throw Error('仅支持本站短链接或有效后缀');
 return u.pathname.slice(3);
}
export function batchTargets(input){
 if(typeof input!=='string'||input.length>16000)throw Error('批量文本过长');
 const rows=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(!rows.length||rows.length>20)throw Error('请输入 1 至 20 条链接');
 return rows;
}
export function csv(rows){
 return '\uFEFF'+rows.map(row=>row.map(value=>{
  let s=String(value??'');
  // Avoid spreadsheet formula injection, including leading whitespace/control characters.
  if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
 }).join(',')).join('\r\n')+'\r\n';
}

// RFC 4180-style bounded parser. Reject malformed quoting rather than guessing.
export function importTargets(input){
 if(typeof input!=='string'||input.length>65536)throw Error('CSV 文件过大');
 input=input.replace(/^\uFEFF/,'');
 const rows=[];let row=[],field='',state=0;
 const cell=()=>{row.push(field);field='';state=0;if(row.length>32)throw Error('CSV 列数超过限制')};
 const record=()=>{cell();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>21)throw Error('最多导入 20 条记录')};
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(state===1){if(c==='"'){if(input[i+1]==='"'){field+='"';i++}else state=2}else field+=c;continue}
  if(c===','){cell();continue}
  if(c==='\r'||c==='\n'){if(c==='\r'&&input[i+1]==='\n')i++;record();continue}
  if(state===2)throw Error('CSV 引号后存在非法字符');
  if(c==='"'){if(field.length)throw Error('CSV 引号位置无效');state=1;continue}
  field+=c;
 }
 if(state===1)throw Error('CSV 引号未闭合');
 if(row.length||field.length||state===2)record();
 if(!rows.length)throw Error('CSV 文件为空');
 const headers=rows[0].map(x=>x.trim().toLowerCase());
 const indexes=headers.map((x,i)=>['url','target','原始网址','原始链接','长链接'].includes(x)?i:-1).filter(i=>i>=0);
 if(indexes.length>1)throw Error('CSV 原网址列不唯一');
 const index=indexes[0]??0,hasHeader=indexes.length===1;
 const body=hasHeader?rows.slice(1):rows;
 if(!hasHeader&&rows.some(r=>r.length!==1))throw Error('多列 CSV 必须包含 URL 或原始网址列名');
 if(!body.length||body.length>20||body.some(r=>r.length!==(hasHeader?headers.length:1)))throw Error('CSV 记录数或列数不正确');
 const urls=body.map(r=>r[index].trim());
 if(urls.some(x=>!/^https?:\/\/\S+$/i.test(x)||x.length>4096))throw Error('CSV 包含空白或无效网址');
 const joined=urls.join('\n');batchTargets(joined);return urls;
}
export function duplicateKey(value){
 try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return value;return u.href}catch{return value}
}
