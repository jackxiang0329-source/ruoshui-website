// Explicit opt-in to the existing private OCR service. Never store tokens or render OCR HTML.
import {readProfessionalOcr,requestProfessional,bytesBase64} from './latex-ai-professional.js';
const modes=Object.freeze({'ocr-image':'paddleocr','ocr-pdf-paddle':'paddleocr','ocr-pdf-mineru':'mineru'});
export async function toolboxOcr(id,file,{origin,token,signal,consent=false,request}={}){
 if(!Object.hasOwn(modes,id))throw Error('未知 OCR 工具');
 if(!consent)throw Error('未授权发送文件');
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin))throw Error('OCR 需要 HTTPS 私有原生服务');
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('请输入私有原生服务令牌（不是模型 API 密钥）');
 if(!file||typeof file.name!=='string'||!Number.isSafeInteger(file.size)||file.size<1||file.size>4*1024*1024)throw Error('请选择4 MiB以内的资料');
 const ext=file.name.split('.').at(-1).toLowerCase().replace(/^jpeg$/,'jpg');
 if(id==='ocr-image'?!['png','jpg'].includes(ext):ext!=='pdf')throw Error('文件格式与识别工具不匹配');
 const result=await readProfessionalOcr(file,{mode:modes[id],origin,token,signal,...(request?{request}:{})});
 signal?.throwIfAborted();
 return result.text;
}

export async function toolboxPdfSecurity(id,file,{origin,token,signal,consent=false,ownerPassword,userPassword,request=requestProfessional}={}){
 if(!['pdf-encrypt','pdf-decrypt'].includes(id))throw Error('未知 PDF 安全工具');
 if(!consent)throw Error('未授权发送文件及密码');
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin))throw Error('需要 HTTPS 私有原生服务');
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('请输入私有原生服务令牌');
 const valid=s=>typeof s==='string'&&s.length>0&&new TextEncoder().encode(s).length<=127&&!/[\x00-\x1f\x7f]/.test(s);
 if(!valid(ownerPassword))throw Error('请输入有效的所有者密码');
 if(id==='pdf-encrypt'&&(!/^[!-~]{12,64}$/.test(ownerPassword)||!valid(userPassword)||!/^[!-~]{12,64}$/.test(userPassword)||ownerPassword===userPassword))throw Error('新密码需为不同的12–64位无空格可打印ASCII字符');
 if(!file||!file.name.toLowerCase().endsWith('.pdf')||!Number.isSafeInteger(file.size)||file.size<5||file.size>4*1024*1024)throw Error('请选择4 MiB以内PDF');
 signal?.throwIfAborted();const data=new Uint8Array(await file.arrayBuffer());signal?.throwIfAborted();
 if(data.length!==file.size||![37,80,68,70,45].every((v,i)=>data[i]===v))throw Error('PDF文件头无效');
 const task={op:id,data:bytesBase64(data),ownerPassword,...(id==='pdf-encrypt'?{userPassword}:{})};
 const result=await request({origin,token,task,signal});signal?.throwIfAborted();
 const name=id==='pdf-encrypt'?'encrypted.pdf':'decrypted.pdf';
 if(result?.engine!=='pikepdf'||result.filename!==name||!(result.bytes instanceof Uint8Array)||result.bytes.length>8*1024*1024||![37,80,68,70,45].every((v,i)=>result.bytes[i]===v))throw Error('无效PDF结果');
 return {name,blob:new Blob([result.bytes],{type:'application/pdf'})};
}

export async function toolboxOfficeRender(id,file,{origin,token,signal,consent=false,request=requestProfessional}={}){
 const odf=id.endsWith('-odf'),compress=id.endsWith('-compress');const format={'docx-render-pdf':'docx','xlsx-render-pdf':'xlsx','pptx-render-pdf':'pptx','docx-odf':'docx','xlsx-odf':'xlsx','pptx-odf':'pptx','docx-compress':'docx','xlsx-compress':'xlsx','pptx-compress':'pptx'}[id];
 if(!['docx','xlsx','pptx'].includes(format))throw Error('未知 Office 渲染工具');
 if(!consent)throw Error('未授权发送文件');
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin))throw Error('需要 HTTPS 私有原生服务');
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('请输入私有原生服务令牌');
 if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith('.'+format)||!Number.isSafeInteger(file.size)||file.size<4||file.size>4*1024*1024)throw Error('请选择4 MiB以内匹配格式的Office文档');
 signal?.throwIfAborted();const data=new Uint8Array(await file.arrayBuffer());signal?.throwIfAborted();
 if(data.length!==file.size||![80,75,3,4].every((v,i)=>data[i]===v))throw Error('Office ZIP文件头无效');
 const result=await request({origin,token,task:{op:odf?'office-odf':compress?'office-compress':'office-pdf',format,data:bytesBase64(data)},signal});signal?.throwIfAborted();
 if(odf||compress){const ext=odf?{docx:'odt',xlsx:'ods',pptx:'odp'}[format]:format,mime={odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',odp:'application/vnd.oasis.opendocument.presentation',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};if(result?.engine!==(compress?'ZIP':'LibreOffice')||result.filename!==(compress?'compressed.':'converted.')+ext||!(result.bytes instanceof Uint8Array)||!result.bytes.length||result.bytes.length>8*1024*1024||![80,75,3,4].every((v,i)=>result.bytes[i]===v)||compress&&result.bytes.length>=data.length)throw Error('无效文档结果或未缩小');return {name:'rhmath-'+result.filename,blob:new Blob([result.bytes],{type:mime[ext]})}}
 if(result?.engine!=='LibreOffice'||result.filename!=='converted.pdf'||!(result.bytes instanceof Uint8Array)||result.bytes.length>8*1024*1024||![37,80,68,70,45].every((v,i)=>result.bytes[i]===v))throw Error('无效PDF结果');
 return {name:'rhmath-'+format+'-rendered.pdf',blob:new Blob([result.bytes],{type:'application/pdf'})};
}

export async function toolboxPdfVerify(file,{origin,token,signal,consent=false,request=requestProfessional}={}){
 if(!consent)throw Error('未授权发送PDF');
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin))throw Error('需要 HTTPS 私有原生服务');
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('请输入私有原生服务令牌');
 if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith('.pdf')||!Number.isSafeInteger(file.size)||file.size<5||file.size>4*1024*1024)throw Error('请选择4 MiB以内PDF');
 signal?.throwIfAborted();const data=new Uint8Array(await file.arrayBuffer());signal?.throwIfAborted();
 if(data.length!==file.size||![37,80,68,70,45].every((v,i)=>data[i]===v))throw Error('PDF文件头无效');
 const r=await request({origin,token,task:{op:'pdf-verify-signature',data:bytesBase64(data)},signal});signal?.throwIfAborted();
 if(r?.engine!=='pyHanko'||r.filename!=='signature-report.json'||typeof r.text!=='string'||r.text.length>120000)throw Error('无效验签报告');
 const report=JSON.parse(r.text);
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
 signal?.throwIfAborted();
 if(report.schema!=='rhmath-pdf-signature-v1'||report.fileSha256!==sha256||!Array.isArray(report.signatures)||report.signatures.length!==report.signatureCount||report.signatures.length>20)throw Error('验签报告与输入文件不一致');
 for(const s of report.signatures){if(!['checked','unresolved','unsupported-timestamp'].includes(s.status)||s.status==='checked'&&(typeof s.intact!=='boolean'||typeof s.valid!=='boolean'||s.certificateTrust!=='not-established'||s.wholeFileCryptographicallyValid!==(s.intact&&s.valid&&s.coverage==='ENTIRE_FILE')))throw Error('验签结果字段不一致')}
 return JSON.stringify(report,null,2);
}

export async function toolboxPortrait(file,{origin,token,consent=false,signal,request=requestProfessional,mode='portrait-mask'}={}){
 if(!['portrait-mask','portrait-selfie'].includes(mode))throw Error('无效模型工具');
 const engine=mode==='portrait-selfie'?'LiteRT':'ONNX Runtime',filename=mode+'.png';
 if(!consent)throw Error('未授权发送图片');
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/.test(origin)||typeof token!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw Error('需要 HTTPS 同源私有服务及令牌');
 const format=file?.name?.split('.').at(-1).toLowerCase().replace(/^jpeg$/,'jpg');
 if(!['png','jpg'].includes(format)||!Number.isSafeInteger(file.size)||file.size<8||file.size>4*1024*1024)throw Error('请选择4 MiB以内PNG/JPEG');
 signal?.throwIfAborted();const data=new Uint8Array(await file.arrayBuffer());signal?.throwIfAborted();
 const magic=format==='png'?[137,80,78,71,13,10,26,10]:[255,216,255];
 if(data.length!==file.size||!magic.every((v,i)=>data[i]===v))throw Error('图片内容与扩展名不匹配');
 const r=await request({origin,token,signal,task:{op:mode,format,data:bytesBase64(data)}});signal?.throwIfAborted();
 if(r?.engine!==engine||r.filename!==filename||!(r.bytes instanceof Uint8Array)||r.bytes.length>8*1024*1024||![137,80,78,71,13,10,26,10].every((v,i)=>r.bytes[i]===v))throw Error('无效遮罩结果');
 return {name:'rhmath-'+filename,blob:new Blob([r.bytes],{type:'image/png'})};
}

// A contract-specific summary is derived only from the existing hash-bound
// pyHanko report. A digest obtained from an independent trusted source is a pin,
// not proof of certificate trust or identity.
export async function toolboxContractVerify(file,{expectedFileSha='',expectedCertificateSha='',...options}={}){
 const pin=(value,label)=>{
  if(typeof value!=='string')throw Error(label+'须为SHA-256十六进制');
  const s=value.trim().toLowerCase();if(s&&!/^[a-f0-9]{64}$/.test(s))throw Error(label+'须为64位SHA-256十六进制');return s||null;
 };
 const filePin=pin(expectedFileSha,'预期文件摘要'),certPin=pin(expectedCertificateSha,'预期证书指纹');
 const report=JSON.parse(await toolboxPdfVerify(file,options));
 const signatures=report.signatures.map(s=>{
  if(s.status!=='checked')return {...s,expectedCertificateMatch:certPin?'unresolved':'not-requested'};
  if(typeof s.certificateSha256!=='string'||!/^[a-f0-9]{64}$/.test(s.certificateSha256))throw Error('验签报告证书指纹无效');
  return {...s,expectedCertificateMatch:certPin?(s.certificateSha256===certPin?'matches':'mismatch'):'not-requested'};
 });
 const fileMatch=filePin?(report.fileSha256===filePin?'matches':'mismatch'):'not-requested';
 const covering=signatures.filter(s=>s.status==='checked'&&s.wholeFileCryptographicallyValid===true);
 const certCovering=certPin?covering.filter(s=>s.expectedCertificateMatch==='matches'):covering;
 const conclusion=report.signatureCount===0?'unsigned':fileMatch==='mismatch'?'file-pin-mismatch':!covering.length?'no-verified-whole-file-signature':certPin&&!certCovering.length?'no-matching-whole-file-certificate':'cryptographic-coverage-only';
 return JSON.stringify({schema:'rhmath-contract-check-v1',fileSha256:report.fileSha256,expectedFileMatch:fileMatch,signatureCount:report.signatureCount,wholeFileSignatureCount:covering.length,matchingWholeFileSignatureCount:certPin?certCovering.length:null,conclusion,signatures,certificateTrust:'not-established',scope:'只检查当前PDF密码学完整性、签名覆盖及用户提供的独立可信摘要/证书指纹是否一致；不验证证书链、撤销、签署时间、签署人身份、修改许可或合同法律效力。指纹匹配不建立信任。'},null,2);
}
