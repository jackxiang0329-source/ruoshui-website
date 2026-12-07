export function sameModel(a,b){return Boolean(a&&b&&['endpoint','protocol','model','key'].every(k=>a[k]===b[k]))}
export function resolveVision({main,probe,manual,helper}){
 if(sameModel(main,probe?.config)&&probe.vision==='yes')return {route:'main',evidence:'实测图像响应'};
 if(helper)return {route:'helper',evidence:'已配置授权视觉辅助模型'};
 if(manual)return {route:'main',evidence:'用户确认视觉能力（未实测）'};
 return {route:'text',evidence:'未确认视觉能力'};
}
export async function probeModel(config,{request,signal,image,expected,nonce}){
 signal?.throwIfAborted();
 let reported='';const text=await request({...config,messages:[{role:'system',content:'只重复用户提供的测试字符串，不解释。'},{role:'user',content:nonce}],signal,onMetadata:m=>{reported=m.model}});
 signal?.throwIfAborted();
 if(text.trim()!==nonce)throw Error('文本能力测试未通过，请核对模型ID');
 let vision='unknown';
 if(image){try{const ans=await request({...config,messages:[{role:'system',content:'读取图像中字符，仅输出字符，不解释。'},{role:'user',content:[{type:'text',text:'识别图中字符'},{type:'image_url',image_url:{url:image}}]}],signal});if(ans.trim()===expected)vision='yes'}catch{signal?.throwIfAborted()}}
 signal?.throwIfAborted();
 return {config:{...config},text:'yes',vision,reportedModel:reported,scope:'小样本测试，仅证明本次响应，失败不等于不支持'};
}
