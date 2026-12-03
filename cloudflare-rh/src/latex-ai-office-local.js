// Bounded browser OOXML authoring using the existing fflate dependency.
// No model-supplied XML, macros, external relationships or executable code.
import {zipSync,strToU8,unzipSync,strFromU8} from 'fflate';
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
 if(spec.toc)body+=wp(wtext('目录'),'Heading1')+wp('<w:fldSimple w:instr=" TOC \\o &quot;1-1&quot; \\h \\z \\u "><w:r><w:t>请在 Word 中更新目录字段</w:t></w:r></w:fldSimple>');
 for(const b of arr(spec.blocks,1,150)){
  if(b?.kind==='paragraph'||b?.kind==='heading'){shape(b,['kind','text']);body+=wp(wtext(txt(b.text)),b.kind==='heading'?'Heading1':'')}
  else if(b?.kind==='equation'){shape(b,['kind','math']);body+=wp('<m:oMath>'+mathNode(b.math)+'</m:oMath>')}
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
function excel(spec){
 shape(spec,['sheets']);const sheets=arr(spec.sheets,1,6),seen=new Set(),files={},over=[['xl/workbook.xml','spreadsheetml.sheet.main'],['xl/styles.xml','spreadsheetml.styles']],links=[];
 const col=i=>String.fromCharCode(65+i);
 let book='';
 for(const [index,sheet] of sheets.entries()){
  shape(sheet,['name','rows']);const name=txt(sheet.name,31);
  if(/[\[\]:*?/\\]/.test(name)||name.startsWith("'")||name.endsWith("'")||seen.has(name.toLowerCase()))throw Error('工作表名称无效。');seen.add(name.toLowerCase());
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
  files[path]=xml+'<worksheet xmlns="'+S+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+width+'" width="18" customWidth="1"/></cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:'+col(width-1)+rows.length+'"/></worksheet>';
 }
 links.push(rel('rId'+(sheets.length+1),'styles','styles.xml'));files['xl/_rels/workbook.xml.rels']=rels(links);
 files['xl/workbook.xml']=xml+'<workbook xmlns="'+S+'" xmlns:r="'+R+'"><bookViews><workbookView/></bookViews><sheets>'+book+'</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
 files['xl/styles.xml']=xml+'<styleSheet xmlns="'+S+'"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF234E70"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 files['_rels/.rels']=rels([rel('rId1','officeDocument','xl/workbook.xml')]);files['[Content_Types].xml']=types(over);return files;
}
export function localOfficeParts(target,spec){
 const raw=JSON.stringify(spec);if(typeof raw!=='string'||raw.length>120000||strToU8(raw).length>350000)throw Error('Office 文稿超限。');
 if(target==='docx')return word(spec);
 if(target==='xlsx')return excel(spec);
 throw Error('本机暂不支持此 Office 格式。');
}
export function generateLocalOffice(target,spec){
 const parts=localOfficeParts(target,spec),entries=Object.fromEntries(Object.entries(parts).map(([p,s])=>[p,strToU8(s)]));
 const bytes=zipSync(entries,{level:6});
 if(!bytes.length||bytes.length>8*1024*1024)throw Error('Office 成果超限。');
 const reopened=unzipSync(bytes);
 if(Object.keys(reopened).length!==Object.keys(parts).length||Object.entries(parts).some(([p,s])=>!reopened[p]||strFromU8(reopened[p])!==s))throw Error('Office 包重读不一致。');
 return {engine:'Office',filename:'document.'+target,bytes,scope:'Browser OOXML package round-trip verified; client rendering and mathematical correctness not verified.'};
}
