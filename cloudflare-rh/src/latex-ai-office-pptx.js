// Fixed, bounded PresentationML layout and native charts. All text is escaped.
const P='http://schemas.openxmlformats.org/presentationml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',C='http://schemas.openxmlformats.org/drawingml/2006/chart';
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns=' xmlns:p="'+P+'" xmlns:a="'+A+'" xmlns:r="'+R+'"';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+R+'/'+type+'" Target="'+target+'"/>';
const rels=items=>head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.join('')+'</Relationships>';
const shape=(v,required,optional=[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))throw Error('PPTX 结构无效。')};
const list=(v,min,max)=>{if(!Array.isArray(v)||v.length<min||v.length>max)throw Error('PPTX 数量超限。');return v};
const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\ufffe\uffff]/u.test(v)||Array.from(v).some(c=>c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff))throw Error('PPTX 文本无效或过长。');return v};
const emu=v=>Math.round(v*914400);
const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const map='<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const override='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const solid=c=>'<a:solidFill><a:srgbClr val="'+c+'"/></a:solidFill>';
const xf=(x,y,w,h)=>'<a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/>';
function textbox(id,value,x,y,w,h,size,color,bold=false){
 return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="Text '+id+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>'+xf(x,y,w,h)+'</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="zh-CN" sz="'+size*100+'" b="'+(bold?1:0)+'">'+solid(color)+'<a:latin typeface="Arial"/><a:ea typeface="Noto Sans CJK SC"/></a:rPr><a:t>'+esc(value)+'</a:t></a:r><a:endParaRPr lang="zh-CN"/></a:p></p:txBody></p:sp>';
}
function theme(accent){
 const cs={dk1:'172B3A',lt1:'FFFFFF',dk2:'243746',lt2:'F5F8FB',accent1:accent,accent2:'4472C4',accent3:'2A9D8F',accent4:'E9C46A',accent5:'E76F51',accent6:'8795A1',hlink:'0563C1',folHlink:'954F72'};
 const font=tag=>'<a:'+tag+'><a:latin typeface="Arial"/><a:ea typeface="Noto Sans CJK SC"/><a:cs typeface="Arial"/></a:'+tag+'>';
 const ph='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
 return head+'<a:theme xmlns:a="'+A+'" name="RHMath"><a:themeElements><a:clrScheme name="RHMath">'+Object.entries(cs).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join('')+'</a:clrScheme><a:fontScheme name="RHMath">'+font('majorFont')+font('minorFont')+'</a:fontScheme><a:fmtScheme name="RHMath"><a:fillStyleLst>'+ph.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+[9525,19050,28575].map(w=>'<a:ln w="'+w+'">'+ph+'<a:prstDash val="solid"/></a:ln>').join('')+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+ph.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
}
// Conservative typography estimate, not a substitute for rendering with the installed font.
export function estimateTextLines(value,width,size){
 let units=0,lines=1;const capacity=width*72/size*.90;
 for(const ch of value){const u=/[\u0020-\u007e]/.test(ch)?(/[MW@%]/.test(ch)?.95:.62):1.08;if(units+u>capacity){lines++;units=0}units+=u}
 return lines;
}
export function fitSlideText(value,width,height,preferred,minimum){
 for(let size=preferred;size>=minimum;size--){const lines=estimateTextLines(value,width,size);if(lines*size*1.28<=height*72)return {size,lines,adjusted:size!==preferred}}
 throw Error('幻灯片文本超过安全排版容量，请拆页，不能删除文字或无限缩小字体。');
}
export function planSlideLayout(slide){
 shape(slide,['title','bullets'],['chart','layout']);
 const has=Object.hasOwn(slide,'chart'),bullets=list(slide.bullets,1,has?4:5).map(b=>text(b,has?42:65));
 const requested=slide.layout??'auto';
 if(!['auto','standard','two-column','focus','chart'].includes(requested))throw Error('未知幻灯片版式。');
 const layout=requested==='auto'?(has?'chart':bullets.length===1?'focus':bullets.length>=4?'two-column':'standard'):requested;
 if(has!==(layout==='chart')||layout==='focus'&&bullets.length!==1||layout==='two-column'&&bullets.length<2)throw Error('幻灯片内容与版式不匹配。');
 const positions=bullets.map((b,i)=>{
  const box=layout==='chart'?[.85,2.25+i*1.08,5.3,1.02,18,16]:layout==='two-column'?[.85+(i%2)*6.10,2.30+Math.floor(i/2)*1.44,5.65,1.25,21,17]:layout==='focus'?[1.25,2.65,10.8,2.6,32,24]:[.85,2.25+i*.88,11.7,.83,20,16];
  const value=layout==='focus'?b:'• '+b;
  return {value,x:box[0],y:box[1],w:box[2],h:box[3],...fitSlideText(value,box[2],box[3],box[4],box[5])};
 });
 return {layout,positions};
}
export function presentationParts(spec,{chartWorkbook}){
 shape(spec,['title','slides'],['theme']);const title=text(spec.title,80),slides=list(spec.slides,1,30),style=spec.theme??'academic';
 if(!['academic','business'].includes(style))throw Error('未知 PPTX 主题。');
 const accent=style==='business'?'264653':'173A52',background=style==='business'?'F5FAF8':'F5F8FB';
 const files={},over=[],put=(path,type,value)=>{files[path]=value;over.push([path,type])},main='presentationml.';
 const common='<p:cSld name="RHMath"><p:spTree>'+group+'</p:spTree></p:cSld>';
 put('ppt/theme/theme1.xml','theme',theme(accent));
 put('ppt/slideMasters/slideMaster1.xml',main+'slideMaster',head+'<p:sldMaster'+ns+'>'+common+map+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
 files['ppt/slideMasters/_rels/slideMaster1.xml.rels']=rels([rel('rId1','slideLayout','../slideLayouts/slideLayout1.xml'),rel('rId2','theme','../theme/theme1.xml')]);
 put('ppt/slideLayouts/slideLayout1.xml',main+'slideLayout',head+'<p:sldLayout'+ns+' type="blank" preserve="1">'+common+override+'</p:sldLayout>');
 files['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=rels([rel('rId1','slideMaster','../slideMasters/slideMaster1.xml')]);
 const presRels=[rel('rId1','slideMaster','slideMasters/slideMaster1.xml')],ids=[];
 for(const [i,slide] of slides.entries()){
  const n=i+1,has=Object.hasOwn(slide,'chart'),plan=planSlideLayout(slide),links=[rel('rId1','slideLayout','../slideLayouts/slideLayout1.xml')];
  const heading=text(slide.title,60);
  let body=textbox(2,title,.65,.32,12,.5,fitSlideText(title,12,.5,16,12).size,'56738A')+textbox(3,heading,.65,.95,12,1.22,fitSlideText(heading,12,1.22,30,22).size,accent,true);
  for(const [j,b] of plan.positions.entries())body+=textbox(4+j,b.value,b.x,b.y,b.w,b.h,b.size,'243746',plan.layout==='focus');
  if(has){
   const ch=slide.chart;shape(ch,['kind','title','categories','values']);
   if(!['column','line'].includes(ch.kind))throw Error('PPTX 图表类型无效。');
   const categories=list(ch.categories,2,10).map(v=>text(v,30)),values=list(ch.values,categories.length,categories.length);
   if(values.some(v=>typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e12))throw Error('PPTX 图表数值无效。');
   const chartTitle=text(ch.title,60),wb=chartWorkbook({kind:ch.kind,title:chartTitle,categories,values});
   if(!(wb.bytes instanceof Uint8Array)||typeof wb.chart!=='string')throw Error('PPTX 图表工作簿无效。');
   const chartPath='ppt/charts/chart'+n+'.xml',embed='Microsoft_Excel_Worksheet'+n+'.xlsx';
   put(chartPath,'drawingml.chart',wb.chart.replace('</c:chartSpace>','<c:externalData xmlns:r="'+R+'" r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>'));
   files['ppt/embeddings/'+embed]=wb.bytes;
   files['ppt/charts/_rels/chart'+n+'.xml.rels']=rels([rel('rId1','package','../embeddings/'+embed)]);
   links.push(rel('rId2','chart','../charts/chart'+n+'.xml'));
   body+='<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="20" name="可编辑图表"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm>'+xf(6.35,2.25,6.25,4.35)+'</p:xfrm><a:graphic><a:graphicData uri="'+C+'"><c:chart xmlns:c="'+C+'" r:id="rId2"/></a:graphicData></a:graphic></p:graphicFrame>';
  }
  body+=textbox(30,n+' / '+slides.length,.65,7.02,12,.35,12,'56738A');
  put('ppt/slides/slide'+n+'.xml',main+'slide',head+'<p:sld'+ns+'><p:cSld><p:bg><p:bgPr>'+solid(background)+'<a:effectLst/></p:bgPr></p:bg><p:spTree>'+group+body+'</p:spTree></p:cSld>'+override+'</p:sld>');
  files['ppt/slides/_rels/slide'+n+'.xml.rels']=rels(links);presRels.push(rel('rId'+(n+1),'slide','slides/slide'+n+'.xml'));ids.push('<p:sldId id="'+(255+n)+'" r:id="rId'+(n+1)+'"/>');
 }
 put('ppt/presentation.xml',main+'presentation.main',head+'<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+ids.join('')+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>');
 files['ppt/_rels/presentation.xml.rels']=rels(presRels);files['_rels/.rels']=rels([rel('rId1','officeDocument','ppt/presentation.xml')]);
 files['[Content_Types].xml']=head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>'+over.map(([p,t])=>'<Override PartName="/'+p+'" ContentType="application/vnd.openxmlformats-officedocument.'+t+'+xml"/>').join('')+'</Types>';
 return files;
}
