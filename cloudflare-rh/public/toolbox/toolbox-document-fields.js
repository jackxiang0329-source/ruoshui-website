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
// Sensitive identifiers are never returned in full, including malformed candidate values.
// Format checks are intentionally limited and are not issuer or checksum verification.
const masked=s=>{const a=Array.from(s);return a.length>=8&&/^[A-Za-z0-9 -]+$/.test(s)?'****'+a.slice(-4).join(''):'（已隐藏）'};
const documentNumber=s=>/^[A-Za-z0-9]{6,20}$/.test(s);
const accountNumber=s=>/^\d{12,30}$/.test(s.replace(/ /g,''));
const fields={
 'identity-fields':[
 ['documentNumber',['公民身份号码','身份证号','身份证号码','id number'],s=>/^\d{17}[\dXx]$/.test(s),masked],
 ['validFrom',['有效期起始','有效期起','valid from'],date],
 ['validUntil',['有效期截止','有效期止','valid until'],s=>s==='长期'||date(s)]],
 'bank-card-fields':[
 ['issuer',['发卡银行','银行名称','issuer','bank'],plain],
 ['cardNumber',['银行卡号','卡号','card number'],accountNumber,masked]],
 'passport-fields':[
 ['documentNumber',['护照号码','护照号','passport no','passport number'],documentNumber,masked],
 ['issueDate',['签发日期','date of issue','issue date'],date],
 ['expiryDate',['有效期至','有效期截止','date of expiry','expiry date'],date]],
 'regional-permit-fields':[
 ['documentNumber',['证件号码','证件号','通行证号码','permit number'],documentNumber,masked],
 ['documentType',['证件类型','document type'],plain],
 ['expiryDate',['有效期至','有效期截止','expiry date'],s=>s==='长期'||date(s)]],
 'vehicle-document-fields':[
 ['documentType',['证件类型','document type'],plain],
 ['plate',['号牌号码','车牌号','plate number'],s=>s.length>=5&&s.length<=16&&/^[\p{Script=Han}A-Za-z0-9·-]+$/u.test(s),s=>s.length>=5?'****'+Array.from(s).slice(-2).join(''):'（已隐藏）'],
 ['registrationDate',['注册日期','登记日期','registration date'],date],
 ['vehicleType',['车辆类型','vehicle type'],plain]],
 'bank-receipt-fields':[
 ['date',['交易日期','入账日期','transaction date'],date],
 ['amount',['交易金额','金额','amount'],amount],
 ['reference',['交易流水号','回单编号','reference no'],documentNumber,masked]],
 'tax-receipt-fields':[
 ['date',['填发日期','开具日期','issue date'],date],
 ['amount',['实缴税额','税款金额','tax paid'],amount],
 ['taxType',['税种','tax type'],plain]],
 'medical-receipt-fields':[
 ['date',['收费日期','开票日期','receipt date'],date],
 ['total',['费用合计','总金额','total'],amount],
 ['selfPaid',['个人支付','自付金额','self paid'],amount]],
 'ride-receipt-fields':[
 ['date',['行程日期','乘车日期','trip date'],date],
 ['total',['行程金额','实付金额','total'],amount],
 ['platform',['平台名称','服务平台','platform'],plain]],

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
 const results=fields[id].map(([key,labels,validate,redact])=>{
  const candidates=[];
  for(const [i,row] of rows.entries()){
   const m=row.trim().match(/^([^:：]{1,50})[:：]\s*(.+)$/);
   if(!m||!labels.some(l=>compact(l)===compact(m[1])))continue;
   const value=m[2].trim();if(!value||value.length>160)continue;
   candidates.push({value,line:i+1,formatValid:validate(value)});
  }
  const unique=[...new Set(candidates.map(c=>c.value))];
  return {field:key,status:!candidates.length?'missing':unique.length>1?'conflict':candidates.every(c=>c.formatValid)?'candidate':'invalid-format',value:unique.length===1?(redact?redact(unique[0]):unique[0]):null,candidates:candidates.slice(0,20).map(c=>({...c,value:redact?redact(c.value):c.value})),candidateCount:candidates.length};
 });
 return {schema:'rhmath-document-fields-v1',template:id,fields:results,reviewRequired:true,scope:'仅按明确标签提取字段候选；不自动纠错、验证证件真伪、校验信用代码或集装箱校验位、查询快递物流或识别复杂版式。请逐项对照原件；证件号码、银行卡号、车牌和交易参考号仅显示部分字符，不提取密码、安全码、住址或诊断。其他字段仍可能含敏感信息。'};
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
