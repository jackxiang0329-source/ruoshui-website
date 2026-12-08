// Decode ordinary text attachments locally; no encoding guess or lossy replacement.
export function decodeAttachmentText(bytes,limit){
 if(!Number.isSafeInteger(limit)||limit<1||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>limit)throw Error('文本附件为空或超过大小限制。');
 const encoding=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
 let value;
 try{value=new TextDecoder(encoding,{fatal:true}).decode(bytes)}catch{throw Error('文本编码无效，请使用 UTF-8 或带 BOM 的 UTF-16。')}
 if(!value.length||value.includes('\0'))throw Error('文本编码无效或正文为空，请使用 UTF-8 或带 BOM 的 UTF-16。');
 if(new TextEncoder().encode(value).length>limit)throw Error('解码后文本超过大小限制，请按章节拆分。');
 return value;
}
