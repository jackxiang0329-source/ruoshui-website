// Verified against AetherLabsAI/GameAnything c93f7c0b7e6ad8108777f567a515b9d14d9b66bb.
export const UPSTREAM_REV='c93f7c0b7e6ad8108777f567a515b9d14d9b66bb';
export const NATIVE_GAMES=Object.freeze({stardew:'星露谷物语',minecraft:'Minecraft',cities_skylines:'城市：天际线',slay_the_spire:'杀戮尖塔',overcooked2:'胡闹厨房 2',sims4:'模拟人生 4',valheim:'英灵神殿',terraria:'泰拉瑞亚',civ6:'文明 VI',ksp:'坎巴拉太空计划',nms:'无人深空'});
const kinds=['memory','adaptation','feature','gameplay'];
export function validateNativeHandoff(p){
 const keys=['schema','title','kind','game','mode','goal'];
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==keys.length||!keys.every(k=>Object.hasOwn(p,k))||p.schema!=='ruoshui-gameanything-handoff/1')throw Error('交接清单格式错误');
 if(!Object.hasOwn(NATIVE_GAMES,p.game)||!kinds.includes(p.kind)||!['native','lab'].includes(p.mode))throw Error('目标游戏、创作类型或构建模式无效');
 if(p.mode==='lab'&&['sims4','nms'].includes(p.game))throw Error('此游戏仅提供本机模式交接');
 if(typeof p.title!=='string'||!p.title.trim()||Array.from(p.title).length>100||/[\x00-\x1f\x7f]/.test(p.title)||typeof p.goal!=='string'||!p.goal.trim()||Array.from(p.goal).length>4000||p.goal.includes('\0'))throw Error('项目名称或需求无效');
 return {schema:p.schema,title:p.title.trim(),kind:p.kind,game:p.game,mode:p.mode,goal:p.goal.trim()};
}
export function nativeHandoffBrief(raw){
 const p=validateNativeHandoff(raw);
 return ['项目：'+p.title,'目标游戏：'+NATIVE_GAMES[p.game]+' ('+p.game+')','创作模式：'+p.kind,'构建位置：'+p.mode,'用户需求：',p.goal,'','先检查正版游戏、依赖与设置指南；用户确认素材发送、费用和构建方案后再运行。仅单机或本地测试，安装前备份存档。'].join('\n');
}

export function verifyNativeReceipt(receipt,manifest,digest){
 const keys=['schema','manifest_sha256','game','kind','mode','at','status','returncode'];
 if(!receipt||typeof receipt!=='object'||Array.isArray(receipt)||Object.keys(receipt).length!==keys.length||!keys.every(k=>Object.hasOwn(receipt,k))||receipt.schema!=='ruoshui-gameanything-receipt/1')throw Error('执行回执格式无效');
 const p=validateNativeHandoff(manifest);
 if(typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest)||receipt.manifest_sha256!==digest||['game','kind','mode'].some(k=>receipt[k]!==p[k]))throw Error('回执与原始交接清单不一致');
 if(typeof receipt.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(receipt.at)||!Number.isFinite(Date.parse(receipt.at))||new Date(receipt.at).toISOString().replace('.000Z','Z')!==receipt.at)throw Error('回执时间无效');
 const code=receipt.returncode,state=receipt.status;
 if(!((state==='cli_exit_zero'&&code===0)||(state==='cli_exit_nonzero'&&Number.isSafeInteger(code)&&code!==0)||(state==='unknown'&&code===null)))throw Error('回执退出状态不一致');
 return {game:p.game,kind:p.kind,mode:p.mode,at:receipt.at,status:state,returncode:code};
}
