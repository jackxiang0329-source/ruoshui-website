// Canonical HTTPS protocol endpoint contract; no network requests.
export function aiEndpoint(raw,protocol='openai',model=''){
 const address=typeof raw==='string'?raw.trim():'';
 // WHATWG URL silently normalizes controls, missing slashes and empty credentials.
 // Reject these before parsing so shared profiles and direct requests use one contract.
 const authority=/^https:\/\/([^/]+)(?:\/|$)/i.exec(address);
 if(!authority||authority[1].includes('@')||/[\x00-\x20\x7f\\?#]/.test(address))throw Error('请输入完整的 HTTPS 地址，不能包含账户、空白、查询参数或片段。');
 const u=new URL(address);
 const suffix={openai:'/chat/completions',responses:'/responses',anthropic:'/messages',gemini:'/models/'};
 if(!Object.hasOwn(suffix,protocol)||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.pathname.endsWith(suffix[protocol]))throw Error('请输入与接口协议匹配的 HTTPS 地址，不能包含账户、查询参数或片段。');
 if(protocol==='gemini'){
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,189}$/.test(model.trim()))throw Error('Gemini 模型 ID 无效，请填写不含 models/ 前缀的模型名。');
  u.pathname+=model.trim()+':generateContent';
 }
 return u.href;
}
