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
