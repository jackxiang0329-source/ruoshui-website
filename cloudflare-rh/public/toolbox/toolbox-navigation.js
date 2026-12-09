import {normalizeDirectoryText,directoryTerms} from '../rh-directory-query.js';
const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(id);
export function filterToolDirectory(tools,query,category,labels={}){
 const terms=directoryTerms(query);
 return tools.filter(t=>{
  if(!validId(t.id)||category&&t.category!==category)return false;
  const label=Object.hasOwn(labels,t.category)?labels[t.category]:'';
  const key=normalizeDirectoryText([t.title,t.id,label].join(' '));
  return terms.every(term=>key.includes(term));
 });
}
// A link is a locator, not an input preset. Discard every unrelated parameter.
export function toolDirectoryHref(id){
 if(!validId(id))throw Error('无效工具标识');
 return '/toolbox/?tool='+encodeURIComponent(id);
}
export function resolveToolDirectoryEntry(tools,search){
 const values=new URLSearchParams(search).getAll('tool');
 if(values.length!==1||!validId(values[0]))return null;
 return tools.find(t=>t.id===values[0])??null;
}

// Only public catalog metadata is exposed; no input defaults, files or secrets.
export function toolboxSearchEntries(tools,labels){
 const seen=new Set();
 return tools.map(t=>{
  if(!validId(t.id)||seen.has(t.id)||typeof t.title!=='string'||!Object.hasOwn(labels,t.category))throw Error('工具目录标识或分类无效');
  seen.add(t.id);
  return {href:toolDirectoryHref(t.id),name:t.title,context:'通用工具箱 · '+labels[t.category],description:t.private?'私有服务，需明确授权及管理员配置':'本机工具，按原工具说明操作',scope:'toolbox'};
 });
}
