// 全平台共享模型能力探测：只发送合成测试内容，服务商标签不证明后端身份。
export function sameModel(a,b){return Boolean(a&&b&&['endpoint','protocol','model','key'].every(k=>a[k]===b[k]))}
export function resolveVision({main,probe,manual,helper}){
 if(sameModel(main,probe?.config)&&probe.vision==='yes')return {route:'main',evidence:'实测图像响应'};
 if(helper)return {route:'helper',evidence:'已配置授权视觉辅助模型'};
 if(manual)return {route:'main',evidence:'用户确认视觉能力（未实测）'};
 return {route:'text',evidence:'未确认视觉能力'};
}
// Provider model labels are claims, not authenticated backend identity.
export function probeModelLabel(value){
 return typeof value==='string'&&value.trim().length<=200&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value)?value.trim():'';
}
export async function probeModel(config,{request,signal,image,expected,nonce,assertCurrent=()=>{}}){
 const target={...config};
 const check=()=>{signal?.throwIfAborted();assertCurrent()};
 check();
 let reported='',visionReported='';const text=await request({...target,messages:[{role:'system',content:'只重复用户提供的测试字符串，不解释。'},{role:'user',content:nonce}],signal,onMetadata:m=>{reported=probeModelLabel(m?.model)}});
 check();
 if(text.trim()!==nonce)throw Error('文本能力测试未通过，请核对模型ID');
 let vision='unknown';
 if(image){
  check();let ans;
  try{ans=await request({...target,messages:[{role:'system',content:'读取图像中字符，仅输出字符，不解释。'},{role:'user',content:[{type:'text',text:'识别图中字符'},{type:'image_url',image_url:{url:image}}]}],signal,onMetadata:m=>{visionReported=probeModelLabel(m?.model)}})}catch{
   // A failed visual probe may be unknown, but stale consent/cancellation
   // must escape this catch and must never produce a capability receipt.
  }
  check();if(typeof ans==='string'&&ans.trim()===expected)vision='yes';
 }
 check();
 const modelLabelsDiffer=Boolean(reported&&visionReported&&reported!==visionReported);
 if(modelLabelsDiffer)vision='unknown';
 return {config:{...target},text:'yes',vision,reportedModel:reported,visionReportedModel:visionReported,modelLabelsDiffer,scope:'小样本测试，仅证明本次响应；模型标签来自服务商自报，不证明实际后端身份。标签不一致时不自动确认视觉能力。'};
}
