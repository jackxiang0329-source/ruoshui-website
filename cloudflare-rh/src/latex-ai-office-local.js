// Bounded browser OOXML authoring using the existing fflate dependency.
// No model-supplied XML, macros, external relationships or executable code.
import {zipSync,strToU8,unzipSync} from 'fflate';
import {presentationParts} from './latex-ai-office-pptx.js';
import {latexToOmml} from './latex-ai-office-math.js';
import {expandResearchSheets} from './latex-ai-office-statistics.js';
import {planNativePivots,nativePivotParts} from './latex-ai-office-pivot.js';
import {validateGeneratedOfficeParts} from './latex-ai-office-package.js';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',M='http://schemas.openxmlformats.org/officeDocument/2006/math',S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',C='http://schemas.openxmlformats.org/package/2006/content-types';
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function shape(v,required,optional=[]){if(!v||typeof v!=='object'||Array.isArray(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))throw Error('Office 文稿字段无效。')}
function arr(v,min,max){if(!Array.isArray(v)||v.length<min||v.length>max)throw Error('Office 文稿数量超限。');return v}
function txt(v,max=2000){if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/u.test(v)||Array.from(v).some(c=>c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff))throw Error('Office 文本无效或过长。');return v}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+R+'/'+type+'" Target="'+target+'"/>';
const rels=rows=>xml+'<Relationships xmlns="'+P+'">'+rows.join('')+'</Relationships>';
const types=rows=>xml+'<Types xmlns="'+C+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+rows.map(([p,t])=>'<Override PartName="/'+p+'" ContentType="application/vnd.openxmlformats-officedocument.'+t+'+xml"/>').join('')+'</Types>';
const wtext=v=>'<w:r><w:t xml:space="preserve">'+esc(v)+'</w:t></w:r>';
const wp=(v,style='')=>'<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+v+'</w:p>';
function mathNode(node,depth=0,budget={n:0}){
 if(depth>6||++budget.n>100)throw Error('公式结构过于复杂。');
 if(typeof node==='string')return '<m:r><m:t xml:space="preserve">'+esc(txt(node,160))+'</m:t></m:r>';
 if(!node||typeof node!=='object'||Array.isArray(node))throw Error('无效数学节点。');
 const part=(tag,v)=>'<m:'+tag+'>'+mathNode(v,depth+1,budget)+'</m:'+tag+'>';
 if(node.kind==='fraction'){shape(node,['kind','numerator','denominator']);return '<m:f>'+part('num',node.numerator)+part('den',node.denominator)+'</m:f>'}
 if(node.kind==='power'){shape(node,['kind','base','exponent']);return '<m:sSup>'+part('e',node.base)+part('sup',node.exponent)+'</m:sSup>'}
 if(node.kind==='subscript'){shape(node,['kind','base','index']);return '<m:sSub>'+part('e',node.base)+part('sub',node.index)+'</m:sSub>'}
 if(node.kind==='sqrt'){shape(node,['kind','body']);return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>'+part('e',node.body)+'</m:rad>'}
 if(node.kind==='sequence'){shape(node,['kind','items']);return arr(node.items,1,20).map(v=>mathNode(v,depth+1,budget)).join('')}
 throw Error('仅支持有界结构化数学公式。');
}
function word(spec){
 shape(spec,['title','blocks'],['header','footer','theme','toc','pageNumbers']);
 if(['toc','pageNumbers'].some(k=>Object.hasOwn(spec,k)&&typeof spec[k]!=='boolean'))throw Error('Word 目录或页码参数无效。');
 const title=txt(spec.title,120),theme=spec.theme??'academic';
 if(!['academic','business'].includes(theme))throw Error('未知 Word 模板。');
 const color=theme==='academic'?'234E70':'264653';
 let body=wp(wtext(title),'Title');
 if(spec.toc)body+=wp(wtext('目录'),'Title')+wp('<w:fldSimple w:instr=" TOC \\o &quot;1-1&quot; \\h \\z \\u "><w:r><w:t>请在 Word 中更新目录字段</w:t></w:r></w:fldSimple>');
 for(const b of arr(spec.blocks,1,150)){
  if(b?.kind==='paragraph'||b?.kind==='heading'){shape(b,['kind','text']);body+=wp(wtext(txt(b.text)),b.kind==='heading'?'Heading1':'')}
  else if(b?.kind==='equation'){if(Object.hasOwn(b,'latex')){shape(b,['kind','latex']);body+=wp(latexToOmml(b.latex))}else{shape(b,['kind','math']);body+=wp('<m:oMath>'+mathNode(b.math)+'</m:oMath>')}}
  else if(b?.kind==='table'){
   shape(b,['kind','rows']);const rows=arr(b.rows,2,50),width=arr(rows[0],1,8).length;
   body+='<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="D4DEE5"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+Array.from({length:width},()=>'<w:gridCol w:w="'+Math.floor(9000/width)+'"/>').join('')+'</w:tblGrid>'+rows.map((row,i)=>'<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':'')+arr(row,width,width).map(v=>'<w:tc><w:tcPr><w:tcW w:w="'+Math.floor(9000/width)+'" w:type="dxa"/>'+(i===0?'<w:shd w:fill="E5EEF4"/>':'')+'</w:tcPr>'+wp(wtext(txt(v,250)))+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
  }else throw Error('不支持的 Word 内容块。');
 }
 const files={},over=[['word/document.xml','wordprocessingml.document.main'],['word/styles.xml','wordprocessingml.styles']],links=[rel('rId1','styles','styles.xml')];
 let sect='';
 for(const [key,id] of [['header','rId2'],['footer','rId3']]){
  if(!Object.hasOwn(spec,key)&&!(key==='footer'&&spec.pageNumbers))continue;
  const p='word/'+key+'1.xml',root=key==='header'?'hdr':'ftr';
  files[p]=xml+'<w:'+root+' xmlns:w="'+W+'">'+wp((Object.hasOwn(spec,key)?wtext(txt(spec[key],160)):'')+(key==='footer'&&spec.pageNumbers?wtext('  第 ' )+'<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>'+wtext(' 页'):''))+'</w:'+root+'>';
  links.push(rel(id,key,key+'1.xml'));over.push([p,'wordprocessingml.'+key]);sect+='<w:'+key+'Reference w:type="default" r:id="'+id+'"/>';
 }
 const style=(id,name,size,extra='')=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+name+'"/>'+(id==='Normal'?'':'<w:basedOn w:val="Normal"/>')+'<w:pPr>'+(id==='Heading1'?'<w:keepNext/>':'')+'<w:spacing w:after="120"/>'+(id==='Heading1'?'<w:outlineLvl w:val="0"/>':'')+'</w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="宋体"/><w:sz w:val="'+size+'"/>'+extra+'</w:rPr></w:style>';
 files['word/styles.xml']=xml+'<w:styles xmlns:w="'+W+'">'+style('Normal','Normal',22)+style('Title','Title',44,'<w:b/><w:color w:val="'+color+'"/>')+style('Heading1','heading 1',30,'<w:b/><w:color w:val="'+color+'"/>')+'</w:styles>';
 files['word/document.xml']=xml+'<w:document xmlns:w="'+W+'" xmlns:m="'+M+'" xmlns:r="'+R+'"><w:body>'+body+'<w:sectPr>'+sect+'<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
 files['word/_rels/document.xml.rels']=rels(links);files['_rels/.rels']=rels([rel('rId1','officeDocument','word/document.xml')]);files['[Content_Types].xml']=types(over);
 return files;
}
// Native chart with a single data series and no external references.
function addExcelChart(files,over,sheet,id,width,values){
 const chart=sheet.chart;shape(chart,['kind','title','categoryColumn','valueColumn','startRow','endRow']);
 const {kind,categoryColumn:cat,valueColumn:val,startRow:a,endRow:b}=chart;
 if(!['column','line'].includes(kind)||![cat,val,a,b].every(Number.isSafeInteger)||cat<1||cat>width||val<1||val>width||cat===val||a<2||b<a+1||b>sheet.rows.length||b-a>49)throw Error('Excel 图表数据范围无效。');
 const title=txt(chart.title,80),range=col=>"'"+sheet.name.replace(/'/g,"''")+"'!$"+String.fromCharCode(64+col)+'$'+a+':$'+String.fromCharCode(64+col)+'$'+b;
 const categories=sheet.rows.slice(a-1,b).map(row=>{const v=row[cat-1];if(typeof v==='string')return txt(v,120);if(typeof v==='number'&&Number.isFinite(v))return String(v);throw Error('图表类别须为文本或数值。')});
 const numbers=values.slice(a-1,b).map(row=>row[val-1]);if(numbers.some(v=>typeof v!=='number'||!Number.isFinite(v)))throw Error('图表数值列含非数值。');
 const CH='http://schemas.openxmlformats.org/drawingml/2006/chart',A='http://schemas.openxmlformats.org/drawingml/2006/main',D='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
 const cache=(tag,rows)=>'<c:'+tag+'>'+(tag==='numCache'?'<c:formatCode>General</c:formatCode>':'')+'<c:ptCount val="'+rows.length+'"/>'+rows.map((v,i)=>'<c:pt idx="'+i+'"><c:v>'+esc(v)+'</c:v></c:pt>').join('')+'</c:'+tag+'>';
 const series='<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+esc(typeof sheet.rows[0][val-1]==='string'?sheet.rows[0][val-1]:'数值')+'</c:v></c:tx>'+(kind==='column'?'<c:spPr><a:solidFill><a:srgbClr val="4472C4"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>':'<c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="4472C4"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>')+'<c:cat><c:strRef><c:f>'+esc(range(cat))+'</c:f>'+cache('strCache',categories)+'</c:strRef></c:cat><c:val><c:numRef><c:f>'+esc(range(val))+'</c:f>'+cache('numCache',numbers)+'</c:numRef></c:val></c:ser>';
 const axes='<c:axId val="10"/><c:axId val="20"/>';
 const graph=kind==='column'?'<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>'+series+axes+'</c:barChart>':'<c:lineChart><c:grouping val="standard"/>'+series+axes+'</c:lineChart>';
 const axis=(type,n,other,pos)=>'<c:'+type+'><c:axId val="'+n+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="'+pos+'"/><c:tickLblPos val="nextTo"/><c:crossAx val="'+other+'"/><c:crosses val="autoZero"/>'+(type==='catAx'?'<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>':'<c:crossBetween val="between"/>')+'</c:'+type+'>';
 const cp='xl/charts/chart'+id+'.xml',dp='xl/drawings/drawing'+id+'.xml';
 files[cp]=xml+'<c:chartSpace xmlns:c="'+CH+'" xmlns:a="'+A+'"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>'+esc(title)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:plotArea><c:layout/>'+graph+axis('catAx',10,20,'b')+axis('valAx',20,10,'l')+'</c:plotArea><c:plotVisOnly val="1"/></c:chart></c:chartSpace>';
 const marker=(tag,c,r)=>'<xdr:'+tag+'><xdr:col>'+c+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+r+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:'+tag+'>';
 files[dp]=xml+'<xdr:wsDr xmlns:xdr="'+D+'" xmlns:a="'+A+'" xmlns:c="'+CH+'" xmlns:r="'+R+'"><xdr:twoCellAnchor>'+marker('from',0,sheet.rows.length+1)+marker('to',Math.max(5,Math.min(width,8)),sheet.rows.length+16)+'<xdr:graphicFrame><xdr:nvGraphicFramePr><xdr:cNvPr id="1" name="数据图表"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+CH+'"><c:chart r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>';
 files['xl/drawings/_rels/drawing'+id+'.xml.rels']=rels([rel('rId1','chart','../charts/chart'+id+'.xml')]);
 files['xl/worksheets/_rels/sheet'+id+'.xml.rels']=rels([rel('rId1','drawing','../drawings/drawing'+id+'.xml')]);
 over.push([cp,'drawingml.chart'],[dp,'drawing']);
 return '<drawing r:id="rId1"/>';
}
function excel(spec){
 if(!spec||typeof spec!=='object'||Array.isArray(spec))throw Error('工作簿规范无效。');
 const {pivots,...base}=spec,planned=planNativePivots(base.sheets,expandResearchSheets(base),pivots),sheets=arr(planned.sheets,1,6),seen=new Set(),files={},over=[['xl/workbook.xml','spreadsheetml.sheet.main'],['xl/styles.xml','spreadsheetml.styles']],links=[];
 const col=i=>String.fromCharCode(65+i);
 let book='',cacheElements='';
 for(const [index,sheet] of sheets.entries()){
  shape(sheet,['name','rows'],['chart']);const name=txt(sheet.name,31);
  if(/[\[\]:*?/\\\r\n\t]/.test(name)||name.startsWith("'")||name.endsWith("'")||seen.has(name.toLowerCase()))throw Error('工作表名称无效。');seen.add(name.toLowerCase());
  const rows=arr(sheet.rows,2,200),width=arr(rows[0],1,20).length,values=[];
  const cells=rows.map((row,i)=>{
   const computed=[];values.push(computed);
   return '<row r="'+(i+1)+'">'+arr(row,width,width).map((v,j)=>{
    const ref=col(j)+(i+1),s=i===0?' s="1"':'',start='<c r="'+ref+'"'+s;
    if(v===null){computed.push(null);return start+'/>'}
    if(typeof v==='string'){computed.push(null);return start+' t="inlineStr"><is><t xml:space="preserve">'+esc(v===''?'':txt(v,500))+'</t></is></c>'}
    if(typeof v==='boolean'){computed.push(null);return start+' t="b"><v>'+(v?1:0)+'</v></c>'}
    if(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12){computed.push(v);return start+'><v>'+v+'</v></c>'}
    shape(v,['formula']);const f=txt(v.formula,60),m=/^(SUM|AVERAGE|MIN|MAX|COUNT|PRODUCT|MEDIAN|STDEV|VAR)\(([A-T])([1-9]\d{0,2}):([A-T])([1-9]\d{0,2})\)$/.exec(f);
    if(!m)throw Error('不支持的 Excel 公式。');const l=m[2].charCodeAt(0)-65,r=m[4].charCodeAt(0)-65,a=+m[3],b=+m[5];
    if(l>r||r>=width||a>b||b>i)throw Error('公式仅可引用本表前面行。');
    const nums=values.slice(a-1,b).flatMap(row=>row.slice(l,r+1)).filter(x=>typeof x==='number'),n=nums.length,sum=nums.reduce((s,x)=>s+x,0),mean=sum/n,sorted=[...nums].sort((a,b)=>a-b);
    let result;switch(m[1]){case 'SUM':result=sum;break;case 'COUNT':result=n;break;case 'AVERAGE':result=mean;break;case 'MIN':result=n?Math.min(...nums):0;break;case 'MAX':result=n?Math.max(...nums):0;break;case 'PRODUCT':result=n?nums.reduce((a,b)=>a*b,1):0;break;case 'MEDIAN':result=n?(sorted[(n-1)>>1]+sorted[n>>1])/2:NaN;break;default:result=n>1?nums.reduce((s,x)=>s+(x-mean)**2,0)/(n-1):NaN;if(m[1]==='STDEV')result=Math.sqrt(result)}
    if(!Number.isFinite(result))throw Error('公式结果不可计算或超出范围。');computed.push(result);return start+'><f>'+esc(f)+'</f><v>'+result+'</v></c>';
   }).join('')+'</row>';
  }).join('');
  const id=index+1,path='xl/worksheets/sheet'+id+'.xml';
  book+='<sheet name="'+esc(name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>';links.push(rel('rId'+id,'worksheet','worksheets/sheet'+id+'.xml'));over.push([path,'spreadsheetml.worksheet']);
  const drawing=Object.hasOwn(sheet,'chart')?addExcelChart(files,over,sheet,id,width,values):'';
  const pivot=planned.pivots.find(p=>p.name===sheet.name);
  if(pivot){const part=nativePivotParts(pivot,id,'rId'+(sheets.length+1+pivot.id));Object.assign(files,part.files);over.push(...part.over);links.push(part.cacheLink);cacheElements+=part.cacheElement;}
  files[path]=xml+'<worksheet xmlns="'+S+'" xmlns:r="'+R+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+width+'" width="18" customWidth="1"/></cols><sheetData>'+cells+'</sheetData>'+(pivot?'':'<autoFilter ref="A1:'+col(width-1)+rows.length+'"/>')+'<pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+drawing+'</worksheet>';
 }
 links.push(rel('rId'+(sheets.length+1),'styles','styles.xml'));files['xl/_rels/workbook.xml.rels']=rels(links);
 files['xl/workbook.xml']=xml+'<workbook xmlns="'+S+'" xmlns:r="'+R+'"><bookViews><workbookView/></bookViews><sheets>'+book+'</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/>'+(cacheElements?'<pivotCaches>'+cacheElements+'</pivotCaches>':'')+'</workbook>';
 files['xl/styles.xml']=xml+'<styleSheet xmlns="'+S+'"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF234E70"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 files['_rels/.rels']=rels([rel('rId1','officeDocument','xl/workbook.xml')]);files['[Content_Types].xml']=types(over);return files;
}
export function localOfficeParts(target,spec){
 const raw=JSON.stringify(spec);if(typeof raw!=='string'||raw.length>120000||strToU8(raw).length>350000)throw Error('Office 文稿超限。');
 if(target==='docx')return word(spec);
 if(target==='xlsx')return excel(spec);
 if(target==='pptx')return presentationParts(spec,{chartWorkbook:({kind,title,categories,values})=>{
  const rows=[['类别',title],...categories.map((v,i)=>[v,values[i]])];
  const sheet={name:'数据',rows};
  const chart=excel({sheets:[{...sheet,chart:{kind,title,categoryColumn:1,valueColumn:2,startRow:2,endRow:rows.length}}]})['xl/charts/chart1.xml'];
  return {chart,bytes:generateLocalOffice('xlsx',{sheets:[sheet]}).bytes};
 }});
 throw Error('本机暂不支持此 Office 格式。');
}
export function generateLocalOffice(target,spec){
 const parts=localOfficeParts(target,spec),evidence=validateGeneratedOfficeParts(target,parts),entries=Object.fromEntries(Object.entries(parts).map(([p,s])=>[p,typeof s==='string'?strToU8(s):s]));
 const bytes=zipSync(entries,{level:6,mtime:new Date('2000-01-01T00:00:00Z')});
 if(!bytes.length||bytes.length>8*1024*1024)throw Error('Office 成果超限。');
 const reopened=unzipSync(bytes);
 if(Object.keys(reopened).length!==Object.keys(parts).length||Object.entries(entries).some(([p,s])=>!reopened[p]||reopened[p].length!==s.length||s.some((v,i)=>v!==reopened[p][i])))throw Error('Office 包重读不一致。');
 return {engine:'Office',filename:'document.'+target,bytes,evidence:{...evidence,roundTrip:true},scope:'Generated OOXML relationships and ZIP round-trip verified; client rendering and mathematical correctness not verified.'};
}
