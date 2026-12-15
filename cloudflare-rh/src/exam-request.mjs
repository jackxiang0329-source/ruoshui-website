import {readResearchJson} from './site-security.mjs';
const ACTIONS=new Set(['generate','search','export']);
const invalid=(status,message)=>Object.assign(new Error(message),{status});
// Validated JSON only; no credentials or unrelated payload fields are forwarded.
export async function readExamRequest(request,action,{timeout=8000}={}){
 if(!ACTIONS.has(action))throw invalid(400,'组卷操作无效');
 if(request.headers.get('Origin')!==new URL(request.url).origin)throw invalid(403,'禁止跨站组卷请求');
 const encoding=request.headers.get('Content-Encoding');
 if(encoding!==null&&encoding.toLowerCase()!=='identity')throw invalid(415,'不支持压缩请求正文');
 const parsed=await readResearchJson(request,{max:20000,timeout});
 if(!parsed.config||typeof parsed.config!=='object'||Array.isArray(parsed.config))throw invalid(400,'缺少组卷配置');
 if(action==='export'){
  if(!['tex','pdf','layout-preflight'].includes(parsed.format)||typeof parsed.solutions!=='boolean'||typeof parsed.digest!=='string'||!/^[a-f0-9]{64}$/.test(parsed.digest))throw invalid(400,'导出参数无效');
  return JSON.stringify({config:parsed.config,digest:parsed.digest,format:parsed.format,solutions:parsed.solutions});
 }
 return JSON.stringify({config:parsed.config});
}
