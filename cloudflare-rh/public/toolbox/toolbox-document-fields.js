// Local, label-based field candidates from user-provided text or OCR.
// Never infer identity, reconstruct missing digits, query a database or attest authenticity.
const fail=m=>{throw Error(m)};
const plain=s=>s.length>=1&&s.length<=160&&!/[\u0000-\u001f\ufffe\uffff]/u.test(s);
const amount=s=>/^(?:CNY|RMB|[¥￥$])?\s*\d{1,12}(?:\.\d{1,2})?$/i.test(s);
const date=s=>{
 const m=s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/);
 if(!m)return false;const [y,mo,d]=m.slice(1).map(Number);
 if(y<1900||y>2100||mo<1||mo>12||d<1||d>31)return false;
 const dt=new Date(Date.UTC(y,mo-1,d));return dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d;
};
const fields={
 'invoice-fields':[
 ['number',['发票号码','发票号','invoice no','invoice number'],s=>/^(?:\d{8}|\d{20})$/.test(s)],
 ['date',['开票日期','invoice date'],date],
 ['total',['价税合计','合计金额','total'],amount],
 ['tax',['税额','tax'],amount]],
 'waybill-fields':[
 ['tracking',['运单号码','运单号','快递单号','tracking number','tracking no','waybill'],s=>/^[A-Za-z0-9-]{6,40}$/.test(s)],
 ['carrier',['承运商','快递公司','carrier'],plain]],
 'business-card-fields':[
 ['name',['姓名','name'],plain],['organization',['公司','单位','company','organization'],plain],
 ['role',['职位','职务','title'],plain],
 ['email',['邮箱','电子邮件','email','e-mail'],s=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)&&s.length<=160],
 ['telephone',['电话','手机','tel','phone'],s=>/^\+?[0-9 ()-]{6,30}$/.test(s)&&s.replace(/\D/g,'').length>=6]],
 'license-fields':[
 ['organization',['企业名称','公司名称','名称','company name'],plain],
 ['creditCode',['统一社会信用代码','信用代码','credit code'],s=>/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(s)],
 ['date',['成立日期','registration date'],date]],
 'container-fields':[
 ['container',['集装箱号','箱号','container no','container number'],s=>/^[A-Z]{3}[UJZ]\d{7}$/.test(s)]]
};
function compact(s){return s.replace(/\s+/g,'').toLowerCase()}
export function extractDocumentFields(id,source){
 if(!Object.hasOwn(fields,id)||typeof source!=='string'||!source.trim()||source.length>20000)fail('请选择有效模板并输入1–20000字符的文本');
 const rows=source.normalize('NFKC').split(/\r\n|\n|\r/);
 if(rows.length>500)fail('文本最多500行');
 const results=fields[id].map(([key,labels,validate])=>{
  const candidates=[];
  for(const [i,row] of rows.entries()){
   const m=row.trim().match(/^([^:：]{1,50})[:：]\s*(.+)$/);
   if(!m||!labels.some(l=>compact(l)===compact(m[1])))continue;
   const value=m[2].trim();if(!value||value.length>160)continue;
   candidates.push({value,line:i+1,formatValid:validate(value)});
  }
  const unique=[...new Set(candidates.map(c=>c.value))];
  return {field:key,status:!candidates.length?'missing':unique.length>1?'conflict':candidates.every(c=>c.formatValid)?'candidate':'invalid-format',value:unique.length===1?unique[0]:null,candidates:candidates.slice(0,20),candidateCount:candidates.length};
 });
 return {schema:'rhmath-document-fields-v1',template:id,fields:results,reviewRequired:true,scope:'仅按明确标签提取字段候选；不自动纠错、验证证件真伪、校验信用代码或集装箱校验位、查询快递物流或识别复杂版式。请逐项对照原件；结果可能含敏感信息。'};
}
export async function documentFields(id,values,{signal,progress}={}){
 const [file,language,pasted]=values,hasText=typeof pasted==='string'&&pasted.trim().length>0;
 if(Boolean(file)===Boolean(hasText))fail('请选择一张图片或粘贴文字，两者只能选一项');
 signal?.throwIfAborted();
 let source=pasted;
 if(file){
  const {localOcr}=await import('./toolbox-local-ocr.js');
  source=await localOcr('local-ocr-image',[file,language],{signal,progress});
  // Existing OCR text prefix is three lines followed by a line break. Extract only actual transcription.
  const header='\n\n--- 图片 ---\n',pos=source.indexOf(header);
  if(pos<0)fail('OCR转录格式异常');
  source=source.slice(pos+header.length);
 }
 signal?.throwIfAborted();
 return extractDocumentFields(id,source);
}
