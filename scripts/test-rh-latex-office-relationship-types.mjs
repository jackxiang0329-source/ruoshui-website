import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateGeneratedOfficeParts as validate} from '../cloudflare-rh/src/latex-ai-office-package.js';
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const prefix='application/vnd.openxmlformats-officedocument.';
const r='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const rels=items=>head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([kind,dest],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+r+kind+'" Target="'+dest+'"/>').join('')+'</Relationships>';
function fixture(root,types,relations){
 const parts=Object.fromEntries(Object.keys(types).map(path=>[path,path.endsWith('.xlsx')?new Uint8Array([80,75,3,4]):'<part/>']));
 parts['[Content_Types].xml']=head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+Object.entries(types).map(([p,t])=>'<Override PartName="/'+p+'" ContentType="'+prefix+t+(p.endsWith('.xlsx')?'':'+xml')+'"/>').join('')+'</Types>';
 parts['_rels/.rels']=rels([['officeDocument',root]]);
 for(const [source,items] of Object.entries(relations)){
  const i=source.lastIndexOf('/');parts[source.slice(0,i+1)+'_rels/'+source.slice(i+1)+'.rels']=rels(items);
 }
 return parts;
}
const word=fixture('word/document.xml',{'word/document.xml':'wordprocessingml.document.main','word/styles.xml':'wordprocessingml.styles','word/header1.xml':'wordprocessingml.header','word/footer1.xml':'wordprocessingml.footer'},{'word/document.xml':[['styles','styles.xml'],['header','header1.xml'],['footer','footer1.xml']]});
const excel=fixture('xl/workbook.xml',{'xl/workbook.xml':'spreadsheetml.sheet.main','xl/styles.xml':'spreadsheetml.styles','xl/worksheets/sheet1.xml':'spreadsheetml.worksheet','xl/drawings/drawing1.xml':'drawing','xl/charts/chart1.xml':'drawingml.chart','xl/pivotCache/cache.xml':'spreadsheetml.pivotCacheDefinition','xl/pivotCache/records.xml':'spreadsheetml.pivotCacheRecords','xl/pivotTables/table.xml':'spreadsheetml.pivotTable'},{'xl/workbook.xml':[['worksheet','worksheets/sheet1.xml'],['styles','styles.xml'],['pivotCacheDefinition','pivotCache/cache.xml']],'xl/worksheets/sheet1.xml':[['drawing','../drawings/drawing1.xml'],['pivotTable','../pivotTables/table.xml']],'xl/drawings/drawing1.xml':[['chart','../charts/chart1.xml']],'xl/pivotCache/cache.xml':[['pivotCacheRecords','records.xml']],'xl/pivotTables/table.xml':[['pivotCacheDefinition','../pivotCache/cache.xml']]});
const ppt=fixture('ppt/presentation.xml',{'ppt/presentation.xml':'presentationml.presentation.main','ppt/slideMasters/master.xml':'presentationml.slideMaster','ppt/slideLayouts/layout.xml':'presentationml.slideLayout','ppt/theme/theme.xml':'theme','ppt/slides/slide1.xml':'presentationml.slide','ppt/charts/chart1.xml':'drawingml.chart','ppt/embeddings/book.xlsx':'spreadsheetml.sheet'},{'ppt/presentation.xml':[['slideMaster','slideMasters/master.xml'],['slide','slides/slide1.xml']],'ppt/slideMasters/master.xml':[['slideLayout','../slideLayouts/layout.xml'],['theme','../theme/theme.xml']],'ppt/slideLayouts/layout.xml':[['slideMaster','../slideMasters/master.xml']],'ppt/slides/slide1.xml':[['slideLayout','../slideLayouts/layout.xml'],['chart','../charts/chart1.xml']],'ppt/charts/chart1.xml':[['package','../embeddings/book.xlsx']]});
for(const [target,parts] of [['docx',word],['xlsx',excel],['pptx',ppt]])test('合法 '+target+' 关系类型图保留',()=>assert.equal(validate(target,parts).parts,Object.keys(parts).length));
function mutate(parts,path,old,replacement){assert.ok(parts[path].includes(old));return {...parts,[path]:parts[path].replace(old,replacement)}}
const cases=[
 ['Word 页眉关系误用页脚类型','docx',word,'word/_rels/document.xml.rels',r+'header',r+'footer'],
 ['Word 样式目标声明为工作簿样式','docx',word,'[Content_Types].xml','wordprocessingml.styles','spreadsheetml.styles'],
 ['Excel 工作表关系误用样式类型','xlsx',excel,'xl/_rels/workbook.xml.rels',r+'worksheet',r+'styles'],
 ['Excel 图表关系误用透视表类型','xlsx',excel,'xl/drawings/_rels/drawing1.xml.rels',r+'chart',r+'pivotTable'],
 ['Excel 透视缓存记录类型错误','xlsx',excel,'[Content_Types].xml','spreadsheetml.pivotCacheRecords','spreadsheetml.pivotCacheDefinition'],
 ['PPT 母版关系误用幻灯片类型','pptx',ppt,'ppt/_rels/presentation.xml.rels',r+'slideMaster',r+'slide'],
 ['PPT 内嵌包关系误用主题类型','pptx',ppt,'ppt/charts/_rels/chart1.xml.rels',r+'package',r+'theme'],
 ['关系部件 MIME 错误','xlsx',excel,'[Content_Types].xml','application/vnd.openxmlformats-package.relationships+xml','application/xml']
];
for(const [name,target,parts,path,old,replacement] of cases)test(name,()=>assert.throws(()=>validate(target,mutate(parts,path,old,replacement)),/关系.*类型/));
test('关系源类型错误，即使目标类型正确也拒绝',()=>{
 const path='word/_rels/header1.xml.rels';
 assert.throws(()=>validate('docx',{...word,[path]:rels([['styles','styles.xml']])}),/关系.*类型/);
});
