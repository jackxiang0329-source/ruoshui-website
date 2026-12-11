// RHMath pilot credentials are a distinct, same-origin-only credential class.
export const PILOT_PATH='/api/ai/v1/chat/completions';
export const PILOT_MODELS=Object.freeze(['rhmath-auto','rhmath-fast','rhmath-deep','rhmath-vision']);
export const validPilotToken=key=>typeof key==='string'&&/^rhmath-pilot-[A-Za-z0-9_-]{32,128}$/.test(key);
export const isPilotModel=model=>PILOT_MODELS.includes(model);
export function pilotPreset(model,origin=globalThis.location?.origin){
 if(!isPilotModel(model)||typeof origin!=='string')throw Error('内置模型只支持 RHMath 同源页面。');
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.origin!==origin)throw Error('内置模型只支持 HTTPS 同源页面。');
 return {protocol:'openai',endpoint:base.origin+PILOT_PATH,model};
}
export function guardPilotCredential({url,key,model,protocol,origin=globalThis.location?.origin}){
 const target=new URL(url);
 const marked=typeof key==='string'&&key.startsWith('rhmath-pilot-');
 const pilotPath=target.pathname===PILOT_PATH,alias=isPilotModel(model);
 if(!marked&&!pilotPath&&!alias)return false;
 if(!validPilotToken(key)||!alias||protocol!=='openai'||typeof origin!=='string'||target.origin!==origin||target.protocol!=='https:'||!pilotPath||target.username||target.password||target.search||target.hash)throw Error('RHMath 内置访问令牌只能用于当前 HTTPS 网站的内置模型接口；禁止发送到第三方，请重新选择配置。');
 return true;
}
export const PILOT_PRESETS=Object.freeze([
 ['rhmath-auto','RHMath 内置 · 自动（文字/单图）'],
 ['rhmath-fast','RHMath 内置 · 快速'],
 ['rhmath-deep','RHMath 内置 · 深度'],
 ['rhmath-vision','RHMath 内置 · 图片识别']
]);
