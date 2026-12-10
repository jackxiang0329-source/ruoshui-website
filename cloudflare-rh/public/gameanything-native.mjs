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
