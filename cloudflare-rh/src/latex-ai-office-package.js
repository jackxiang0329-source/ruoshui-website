// Validate the fixed OOXML parts produced by RHMath, not arbitrary uploaded ZIPs.
// This is a structural check, not ECMA-376 schema, visual or Office-client validation.
const roots={docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'};
const mainTypes={docx:'wordprocessingml.document.main',xlsx:'spreadsheetml.sheet.main',pptx:'presentationml.presentation.main'};
const prefix='application/vnd.openxmlformats-officedocument.';
const relationshipPrefix='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
// Relationship MIME and endpoints must match the fixed RHMath authoring graph.
const relationshipMime='application/vnd.openxmlformats-package.relationships+xml';
const edgeTypes={
 styles:[['wordprocessingml.document.main','wordprocessingml.styles'],['spreadsheetml.sheet.main','spreadsheetml.styles']],
 header:[['wordprocessingml.document.main','wordprocessingml.header']],
 footer:[['wordprocessingml.document.main','wordprocessingml.footer']],
 worksheet:[['spreadsheetml.sheet.main','spreadsheetml.worksheet']],
 drawing:[['spreadsheetml.worksheet','drawing']],
 chart:[['drawing','drawingml.chart'],['presentationml.slide','drawingml.chart']],
 pivotCacheDefinition:[['spreadsheetml.sheet.main','spreadsheetml.pivotCacheDefinition'],['spreadsheetml.pivotTable','spreadsheetml.pivotCacheDefinition']],
 pivotCacheRecords:[['spreadsheetml.pivotCacheDefinition','spreadsheetml.pivotCacheRecords']],
 pivotTable:[['spreadsheetml.worksheet','spreadsheetml.pivotTable']],
 slideMaster:[['presentationml.presentation.main','presentationml.slideMaster'],['presentationml.slideLayout','presentationml.slideMaster']],
 slideLayout:[['presentationml.slideMaster','presentationml.slideLayout'],['presentationml.slide','presentationml.slideLayout']],
 theme:[['presentationml.slideMaster','theme']],
 slide:[['presentationml.presentation.main','presentationml.slide']],
 package:[['drawingml.chart','spreadsheetml.sheet']]
};
// The generator emits these exact element and attribute names, not arbitrary XML.
const referenceTypes={
 'w:headerReference':'header','w:footerReference':'footer',
 sheet:'worksheet',drawing:'drawing',pivotCache:'pivotCacheDefinition',
 pivotCacheDefinition:'pivotCacheRecords',pivotTableDefinition:'pivotCacheDefinition',
 'c:chart':'chart','c:externalData':'package',
 'p:sldMasterId':'slideMaster','p:sldLayoutId':'slideLayout','p:sldId':'slide'
};
const pathPattern=/^[A-Za-z0-9_\[\].-]+(?:\/[A-Za-z0-9_\[\].-]+)*$/;
function validPath(path){
 return typeof path==='string'&&path.length<=240&&pathPattern.test(path)&&!path.split('/').some(p=>p==='.'||p==='..');
}
function resolvePart(source,target){
 if(typeof target!=='string'||!pathPattern.test(target)||target.length>240)throw Error('Office 文件关系含非法目标。');
 const out=source?source.split('/').slice(0,-1):[];
 for(const part of target.split('/')){
  if(part==='..'){if(!out.length)throw Error('Office 文件关系越出包根目录。');out.pop()}
  else if(part!=='.')out.push(part);
 }
 const path=out.join('/');
 if(!validPath(path))throw Error('Office 文件关系路径无效。');
 return path;
}
function readAttributes(raw){
 const attrs={};
 let rest=raw.trim();
 while(rest){
  const m=/^([A-Za-z][A-Za-z0-9]*)="([^"]*)"(?:\s+|$)/.exec(rest);
  if(!m||Object.hasOwn(attrs,m[1]))throw Error('Office 关系或类型声明属性无效。');
  attrs[m[1]]=m[2];rest=rest.slice(m[0].length);
 }
 return attrs;
}
function fixedList(xml,root,namespace,allowed){
 if(typeof xml!=='string'||xml.length>200000)throw Error('Office 声明无效或过长。');
 const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const start='<'+root+' xmlns="'+namespace+'">',end='</'+root+'>';
 if(!xml.startsWith(prefix+start)||!xml.endsWith(end))throw Error('Office 声明结构无效。');
 let rest=xml.slice((prefix+start).length,-end.length),items=[];
 while(rest){
  const m=/^<([A-Za-z]+)\s+([^<>]*?)\/>/.exec(rest);
  if(!m||!allowed.includes(m[1])||items.length>=1000)throw Error('Office 声明包含未支持内容。');
  items.push({kind:m[1],attrs:readAttributes(m[2])});rest=rest.slice(m[0].length);
 }
 return items;
}
export function validateGeneratedOfficeParts(target,parts){
 if(!Object.hasOwn(roots,target)||!parts||typeof parts!=='object'||Array.isArray(parts))throw Error('Office 包格式无效。');
 const names=Object.keys(parts),set=new Set(names);
 if(names.length<3||names.length>500||new Set(names.map(n=>n.toLowerCase())).size!==names.length||names.some(n=>!validPath(n)))throw Error('Office 包文件数量或路径无效。');
 const defaults=new Map(),overrides=new Map();
 for(const {kind,attrs:a} of fixedList(parts['[Content_Types].xml'],'Types','http://schemas.openxmlformats.org/package/2006/content-types',['Default','Override'])){
  if(Object.keys(a).length!==2||typeof a.ContentType!=='string'||!/^[A-Za-z0-9.+/-]+$/.test(a.ContentType)||/macroEnabled|vba|activeX/i.test(a.ContentType))throw Error('Office 文件类型声明无效。');
  if(kind==='Default'){
   if(!/^[a-z0-9]+$/.test(a.Extension||'')||defaults.has(a.Extension))throw Error('Office 默认类型冲突。');
   defaults.set(a.Extension,a.ContentType);
  }else{
   const path=a.PartName?.startsWith('/')?a.PartName.slice(1):'';
   if(!validPath(path)||!set.has(path)||overrides.has(path))throw Error('Office 文件类型引用无效。');
   overrides.set(path,a.ContentType);
  }
 }
 const typeOf=path=>overrides.get(path)||defaults.get(path.split('.').at(-1));
 if(typeOf(roots[target])!==prefix+mainTypes[target]+'+xml'||!set.has(roots[target]))throw Error('Office 主文档类型不匹配。');
 const edges=new Map(),relationshipIds=new Map();
 let mainCount=0,relationshipCount=0;
 for(const name of names){
  if(name==='[Content_Types].xml')continue;
  const value=parts[name],type=typeOf(name);
  if(!type||/macroEnabled|vba|activeX/i.test(name)||typeof value!=='string'&&!(value instanceof Uint8Array))throw Error('Office 包含未声明或不支持的部件。');
  if(name.endsWith('.xlsx')){
   if(!(value instanceof Uint8Array)||value.length<4||value.length>8*1024*1024||value[0]!==80||value[1]!==75||value[2]!==3||value[3]!==4||type!==prefix+'spreadsheetml.sheet')throw Error('Office 内嵌工作簿无效。');
   continue;
  }
  if(typeof value!=='string'||!name.endsWith('.xml')&&!name.endsWith('.rels')||/<!DOCTYPE|<!ENTITY/i.test(value))throw Error('Office XML 部件无效。');
  if(!name.endsWith('.rels'))continue;
  if(type!==relationshipMime)throw Error('Office 关系部件类型不匹配。');
  const m=/^(?:(.*)\/)?_rels\/([^/]+)\.rels$/.exec(name);
  let source='';
  if(name!=='_rels/.rels'){
   if(!m)throw Error('Office 关系部件路径无效。');
   source=(m[1]?m[1]+'/':'')+m[2];
   if(!set.has(source)||source.endsWith('.rels'))throw Error('Office 关系源部件不存在。');
  }
  const ids=new Map(),targets=[];
  for(const {attrs:a} of fixedList(value,'Relationships','http://schemas.openxmlformats.org/package/2006/relationships',['Relationship'])){
   if(Object.keys(a).length!==3||!/^rId[1-9]\d*$/.test(a.Id||'')||ids.has(a.Id)||!a.Type?.startsWith(relationshipPrefix))throw Error('Office 关系标识或类型无效。');
   const kind=a.Type.slice(relationshipPrefix.length);
   if(!['officeDocument','styles','header','footer','worksheet','drawing','chart','pivotCacheDefinition','pivotCacheRecords','pivotTable','slideMaster','slideLayout','theme','slide','package'].includes(kind))throw Error('Office 关系不在允许范围。');
   ids.set(a.Id,kind);
   const dest=resolvePart(source,a.Target);
   if(!set.has(dest)||dest.endsWith('.rels')||dest==='[Content_Types].xml')throw Error('Office 文件关系目标不存在。');
   if(kind==='officeDocument'){if(source||dest!==roots[target])throw Error('Office 主文档关系不匹配。');mainCount++}
   else if(!source||!edgeTypes[kind]?.some(([from,to])=>typeOf(source)===prefix+from+'+xml'&&typeOf(dest)===prefix+to+(kind==='package'?'':'+xml')))throw Error('Office 关系源或目标部件类型不匹配。');
   if(kind==='package'&&!dest.endsWith('.xlsx'))throw Error('Office 嵌入文件类型无效。');
   targets.push(dest);relationshipCount++;
  }
  edges.set(source,targets);relationshipIds.set(source,ids);
 }
 for(const name of names){
  if(!name.endsWith('.xml')||name==='[Content_Types].xml')continue;
  // RHMath emits these exact namespace prefixes; user text is escaped before inclusion.
  for(const tag of parts[name].matchAll(/<([A-Za-z][\w:.-]*)(?:\s[^<>]*?)?\s*\/?>/g)){
   for(const m of tag[0].matchAll(/\sr:(id|embed|link)="([^"]+)"/g)){
    const actual=relationshipIds.get(name)?.get(m[2]);
    if(!actual)throw Error('Office XML 引用了不存在的关系标识。');
    if(m[1]!=='id'||!Object.hasOwn(referenceTypes,tag[1])||referenceTypes[tag[1]]!==actual)throw Error('Office XML 元素与引用关系类型不匹配。');
   }
  }
 }
 if(mainCount!==1)throw Error('Office 必须包含唯一主文档关系。');
 const reached=new Set(),queue=[''];
 while(queue.length){const p=queue.pop();for(const dest of edges.get(p)||[]){if(!reached.has(dest)){reached.add(dest);queue.push(dest)}}}
 if(names.some(p=>p!=='[Content_Types].xml'&&!p.endsWith('.rels')&&!reached.has(p)))throw Error('Office 包中存在未关联的部件。');
 return {parts:names.length,relationships:relationshipCount,scope:'generated-parts-relationships'};
}
