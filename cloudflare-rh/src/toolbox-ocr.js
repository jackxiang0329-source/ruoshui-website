// Explicit opt-in to the existing private OCR service. Never store tokens or render OCR HTML.
import {readProfessionalOcr} from './latex-ai-professional.js';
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
