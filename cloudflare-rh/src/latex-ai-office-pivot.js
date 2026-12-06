import {officeNumericAggregate} from './latex-ai-office-statistics.js';
// Native Excel pivot tables: one row field and one numeric measure, with local cache.
// Multi-factor grouping is handled separately by researchRows. No external sources.
const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships';
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+R+'/'+type+'" Target="'+target+'"/>';
const rels=items=>xml+'<Relationships xmlns="'+P+'">'+items.join('')+'</Relationships>';
const numeric=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e12;
const string=x=>typeof x==='string'&&x.trim()&&x.length<=100&&!/[\u0000-\u001f\ufffe\uffff]/u.test(x);
const col=i=>String.fromCharCode(65+i);
export function planNativePivots(original,expanded,pivots){
 if(pivots===undefined)return {sheets:expanded,pivots:[]};
 if(!Array.isArray(pivots)||!pivots.length||pivots.length>3||expanded.length+pivots.length>6)throw Error('原生透视表数量超限。');
 const names=new Set(expanded.map(s=>String(s.name).toLowerCase())),sheets=[...expanded],plans=[];
 for(const task of pivots){
  if(!task||typeof task!=='object'||Array.isArray(task)||Object.keys(task).length!==5||!['source','name','row','value','aggregation'].every(k=>Object.hasOwn(task,k)))throw Error('透视配置字段无效。');
  const source=original.find(s=>s.name===task.source),name=task.name;
  if(!source||!string(name)||name.length>31||names.has(name.toLowerCase())||!['sum','mean','count'].includes(task.aggregation))throw Error('透视源、输出表名或聚合无效。');
  const rows=source.rows;
  if(!Array.isArray(rows)||rows.length<2||rows.length>200||!Array.isArray(rows[0]))throw Error('透视数据范围无效。');
  const headers=rows[0],width=headers.length,ri=task.row-1,vi=task.value-1;
  if(width<2||width>20||headers.some(v=>!string(v))||new Set(headers.map(v=>v.toLowerCase())).size!==width||![task.row,task.value].every(Number.isSafeInteger)||ri<0||vi<0||ri>=width||vi>=width||ri===vi)throw Error('透视字段无效。');
  const data=rows.slice(1);
  // Homogeneous raw columns only: category text, measure number, no formulas or missing values.
  const kinds=headers.map((_,i)=>data.every(r=>Array.isArray(r)&&r.length===width&&string(r[i]))?'s':data.every(r=>Array.isArray(r)&&r.length===width&&numeric(r[i]))?'n':null);
  if(kinds.some(k=>!k)||kinds[ri]!=='s'||kinds[vi]!=='n')throw Error('原生透视表需要完整原始数据、文本行字段和数值度量。');
  const unique=headers.map((_,i)=>[...new Set(data.map(r=>r[i]))]);
  if(unique[ri].length>100)throw Error('透视行分组超过100。');
  const agg=values=>officeNumericAggregate(({sum:'SUM',mean:'AVERAGE',count:'COUNT'})[task.aggregation],values);
  const caption=({'sum':'合计','mean':'均值','count':'计数'})[task.aggregation]+' · '+headers[vi];
  const grouped=unique[ri].map(key=>[key,agg(data.filter(r=>r[ri]===key).map(r=>r[vi]))]);
  const result=[[headers[ri],caption],...grouped,['总计',agg(data.map(r=>r[vi]))]];
  if(result.slice(1).some(r=>!numeric(r[1])))throw Error('透视结果超出数值范围。');
  names.add(name.toLowerCase());sheets.push({name,rows:result});
  plans.push({id:plans.length+1,name,source:source.name,headers,data,kinds,unique,ri,vi,caption,aggregation:task.aggregation,result});
 }
 return {sheets,pivots:plans};
}
export function nativePivotParts(plan,sheetId,cacheRelId){
 const {id,source,headers,data,kinds,unique,ri,vi,caption,aggregation,result}=plan,files={},over=[];
 const put=(path,type,body)=>{files[path]=body;over.push([path,'spreadsheetml.'+type])};
 const cache='xl/pivotCache/pivotCacheDefinition'+id+'.xml',records='xl/pivotCache/pivotCacheRecords'+id+'.xml',table='xl/pivotTables/pivotTable'+id+'.xml';
 const fields=headers.map((h,i)=>{
  const values=unique[i],kind=kinds[i],flags=kind==='n'?' containsString="0" containsNumber="1" containsSemiMixedTypes="0" containsInteger="'+(values.every(Number.isInteger)?1:0)+'"':'';
  return '<cacheField name="'+esc(h)+'" numFmtId="0"><sharedItems count="'+values.length+'"'+flags+'>'+values.map(v=>'<'+kind+' v="'+esc(v)+'"/>').join('')+'</sharedItems></cacheField>';
 }).join('');
 put(cache,'pivotCacheDefinition',xml+'<pivotCacheDefinition xmlns="'+S+'" xmlns:r="'+R+'" r:id="rId1" saveData="1" refreshOnLoad="0" createdVersion="6" refreshedVersion="6" minRefreshableVersion="3" recordCount="'+data.length+'"><cacheSource type="worksheet"><worksheetSource ref="A1:'+col(headers.length-1)+(data.length+1)+'" sheet="'+esc(source)+'"/></cacheSource><cacheFields count="'+headers.length+'">'+fields+'</cacheFields></pivotCacheDefinition>');
 put(records,'pivotCacheRecords',xml+'<pivotCacheRecords xmlns="'+S+'" count="'+data.length+'">'+data.map(row=>'<r>'+row.map((v,i)=>'<x v="'+unique[i].indexOf(v)+'"/>').join('')+'</r>').join('')+'</pivotCacheRecords>');
 files['xl/pivotCache/_rels/pivotCacheDefinition'+id+'.xml.rels']=rels([rel('rId1','pivotCacheRecords','pivotCacheRecords'+id+'.xml')]);
 const pivFields=headers.map((_,i)=>i===ri?'<pivotField axis="axisRow" showAll="0" defaultSubtotal="0"><items count="'+(unique[i].length+1)+'">'+unique[i].map((_,j)=>'<item x="'+j+'"/>').join('')+'<item t="default"/></items></pivotField>':i===vi?'<pivotField dataField="1" showAll="0"/>':'<pivotField showAll="0"/>').join('');
 const rowItems=unique[ri].map((_,i)=>'<i><x v="'+i+'"/></i>').join('')+'<i t="grand"><x/></i>';
 const subtotal=aggregation==='mean'?'average':aggregation;
 put(table,'pivotTable',xml+'<pivotTableDefinition xmlns="'+S+'" xmlns:r="'+R+'" r:id="rId1" name="RHMathPivot'+id+'" cacheId="'+id+'" dataCaption="数值" grandTotalCaption="总计" rowGrandTotals="1" colGrandTotals="1" createdVersion="6" updatedVersion="6" minRefreshableVersion="3" useAutoFormatting="1"><location ref="A1:B'+result.length+'" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/><pivotFields count="'+headers.length+'">'+pivFields+'</pivotFields><rowFields count="1"><field x="'+ri+'"/></rowFields><rowItems count="'+(unique[ri].length+1)+'">'+rowItems+'</rowItems><dataFields count="1"><dataField name="'+esc(caption)+'" fld="'+vi+'" subtotal="'+subtotal+'" baseField="0" baseItem="0"/></dataFields><pivotTableStyleInfo name="PivotStyleMedium9" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/></pivotTableDefinition>');
 files['xl/pivotTables/_rels/pivotTable'+id+'.xml.rels']=rels([rel('rId1','pivotCacheDefinition','../pivotCache/pivotCacheDefinition'+id+'.xml')]);
 files['xl/worksheets/_rels/sheet'+sheetId+'.xml.rels']=rels([rel('rId1','pivotTable','../pivotTables/pivotTable'+id+'.xml')]);
 return {files,over,cacheLink:rel(cacheRelId,'pivotCacheDefinition','pivotCache/pivotCacheDefinition'+id+'.xml'),cacheElement:'<pivotCache cacheId="'+id+'" r:id="'+cacheRelId+'"/>'};
}
