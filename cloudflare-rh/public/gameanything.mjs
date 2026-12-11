const modes=Object.freeze({memory:'记忆重现',adaptation:'故事改编',feature:'游戏功能',gameplay:'玩法设计'});
export function buildBrief({mode,game,goal}={}){
 if(!Object.hasOwn(modes,mode))throw Error('请选择有效创作方向');
 if(typeof game!=='string'||game.length>120||typeof goal!=='string'||goal.length>4000)throw Error('输入无效或超长');
 if(!game.trim()||!goal.trim())throw Error('请填写目标游戏与创作目标');
 return ['# GameAnything 创作任务书','创作方向：'+modes[mode],'目标游戏：'+game.trim(),'','## 创作目标',goal.trim(),'','## 执行边界','仅使用有权使用的素材和合法持有的游戏。','在隔离工作目录中先备份存档，再构建、试玩、记录问题与有限轮次修复。','不访问百宝箱会话、密钥或私人文件；外部服务和资源消耗需用户另行授权。','最终交付：可安装工程、运行说明、试玩证据、已知缺陷与恢复步骤。'].join('\n');
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),out=$('gaOutput'),status=$('gaStatus'),save=$('gaSave');
 for(const id of ['gaMode','gaGame','gaGoal'])$(id).addEventListener('input',()=>{out.value='';save.disabled=true;status.textContent='输入已变更，请重新生成。'});
 $('gaGenerate').addEventListener('click',()=>{try{out.value=buildBrief({mode:$('gaMode').value,game:$('gaGame').value,goal:$('gaGoal').value});save.disabled=false;status.textContent='任务书已生成，尚未调用模型或游戏引擎。'}catch(e){out.value='';save.disabled=true;status.textContent=e.message}});
 save.addEventListener('click',()=>{if(!out.value)return;const url=URL.createObjectURL(new Blob([out.value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='gameanything-brief.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
