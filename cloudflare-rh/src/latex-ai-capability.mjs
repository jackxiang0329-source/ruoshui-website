// Shared challenge implementation for the existing publication and exam workbenches.
import {requestAiProject,aiEndpoint} from './latex-ai-project.js';
export const PROBE_OUTPUT_TOKENS=256;
export function createVisionProbe(code=crypto.randomUUID().replaceAll('-','').slice(0,6).toUpperCase(),makeCanvas=()=>document.createElement('canvas')){
 if(!/^[0-9A-F]{6}$/.test(code))throw Error('无效测试图像参数。');
 const canvas=makeCanvas();canvas.width=320;canvas.height=110;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('无法生成本机测试图片。');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,320,110);ctx.fillStyle='#111';ctx.font='bold 45px monospace';ctx.fillText(code,25,70);
 return {expected:code,image:canvas.toDataURL('image/png')};
}
export async function runCapabilityChallenge(config,{request=requestAiProject,signal,kind='text',nonce,vision=null}){
 if(!['text','vision'].includes(kind))throw Error('无效测试类型。');
 const expected=kind==='text'?nonce:vision?.expected;
 if(typeof expected!=='string'||!expected||expected.length>32)throw Error('无效测试挑战。');
 if(kind==='vision'&&(!vision||typeof vision.image!=='string'||!vision.image||vision.image.length>65536))throw Error('无效合成测试图片。');
 const messages=kind==='text'?[{role:'system',content:'只重复用户提供的测试字符串，不解释。'},{role:'user',content:expected}]:[{role:'system',content:'读取图像中字符，仅输出字符，不解释。'},{role:'user',content:[{type:'text',text:'识别图中字符'},{type:'image_url',image_url:{url:vision.image}}]}];
 signal?.throwIfAborted();let reported='';
 const reply=await request({...config,messages,signal,probeBudget:PROBE_OUTPUT_TOKENS,onMetadata:m=>reported=m.model});
 signal?.throwIfAborted();
 reported=typeof reported==='string'&&/^[A-Za-z0-9._:/@+-]{1,190}$/.test(reported)?reported:'';
 return {kind,requested:config.model.trim(),reported,identity:!reported?'missing':reported===config.model.trim()?'match':'different',challengePassed:reply.trim()===expected,outputTokensRequested:PROBE_OUTPUT_TOKENS};
}
export async function probeModel({endpoint,key,model,protocol,signal,kind='text',vision=null,fetcher=fetch,challenge=()=>crypto.randomUUID().replaceAll('-','').slice(0,12)}){
 if(!['text','vision'].includes(kind)||typeof key!=='string'||!key.trim()||typeof model!=='string'||!model.trim())throw Error('请核对模型配置。');
 aiEndpoint(endpoint,protocol,model);
 let nonce;
 if(kind==='text'){const value=challenge();if(typeof value!=='string'||!/^[a-f0-9]{12}$/.test(value))throw Error('无效测试挑战。');nonce='RHMath-'+value}
 else if(!vision||!/^[0-9A-F]{6}$/.test(vision.expected)||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(vision.image))throw Error('无效合成测试图片。');
 return runCapabilityChallenge({endpoint,key,model,protocol,fetcher},{signal,kind,nonce,vision});
}
export function describeModelProbe(result){
 const mode=result.kind==='vision'?'合成图片挑战':'文本挑战';
 const identity=result.identity==='match'?'返回模型标识一致':result.identity==='different'?'返回标识不同（可能为别名或路由，须核对服务商）':'未提供可识别的模型标识';
 return mode+(result.challengePassed?'通过':'未通过（接口返回了文本，但未正确回答挑战）')+'。请求模型：'+result.requested+'；服务返回：'+(result.reported||'未提供')+'；'+identity+'。'+(result.kind==='vision'?'单次合成图片测试不保证真实资料识别。':'未验证视觉、推理或流式能力。')+' 已请求256输出Token上限，不保证服务商遵守或实际计费。';
}
