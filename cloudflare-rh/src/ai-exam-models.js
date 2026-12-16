import {runCapabilityChallenge} from './latex-ai-capability.mjs';
export function sameModel(a,b){return Boolean(a&&b&&['endpoint','protocol','model','key'].every(k=>a[k]===b[k]))}
export function resolveVision({main,probe,manual,helper}){
 if(sameModel(main,probe?.config)&&probe.vision==='yes')return {route:'main',evidence:'实测图像响应'};
 if(helper)return {route:'helper',evidence:'已配置授权视觉辅助模型'};
 if(manual)return {route:'main',evidence:'用户确认视觉能力（未实测）'};
 return {route:'text',evidence:'未确认视觉能力'};
}
export async function probeModel(config,{request,signal,image,expected,nonce,assertCurrent=()=>{}}){
 assertCurrent();const text=await runCapabilityChallenge(config,{request,signal,kind:'text',nonce});assertCurrent();
 if(!text.challengePassed)throw Error('文本能力测试未通过，请核对模型ID');
 let vision='unknown',visionReportedModel='';
 if(image){assertCurrent();try{const ans=await runCapabilityChallenge(config,{request,signal,kind:'vision',vision:{image,expected}});visionReportedModel=ans.reported;if(ans.challengePassed)vision='yes'}catch{signal?.throwIfAborted()}assertCurrent()}
 signal?.throwIfAborted();
 // Provider labels are claims, not authenticated backend identity.
 const modelLabelsDiffer=Boolean(text.reported&&visionReportedModel&&text.reported!==visionReportedModel);
 if(modelLabelsDiffer)vision='unknown';
 return {config:{...config},text:'yes',vision,reportedModel:text.reported,visionReportedModel,modelLabelsDiffer,scope:'小样本测试，仅证明本次响应；模型标签来自服务商自报，不证明实际后端身份。标签不一致时不自动确认视觉能力。失败不等于不支持。'};
}
