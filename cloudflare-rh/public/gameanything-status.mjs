// Read-only adapter for GameAnything status show --json (upstream c93f7c0).
export const STATUS_LIMIT=256*1024;
const groups=Object.freeze({
 items:['id','text','state','since','verified_by','evidence'],
 known_issues:['id','text','severity','since','plan'],
 regressions:['id','item','what','broke_in','cause','fixed_in'],
 recheck:['id','text','last_build','last_result','at','by'],
 open_feedback:['event','text','at','state'],
 decisions:['at','text','event']
});
const states=['done','partial','todo','broken','regressed'];
function field(value,max=2000){if(value===null||value===undefined)return '';if(typeof value!=='string'||value.length>max)throw Error('状态字段类型或长度无效');return value}
export function parseNativeStatus(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>STATUS_LIMIT)throw Error('状态 JSON 为空或超过256 Ki字符');
 let obj;try{obj=JSON.parse(raw)}catch{throw Error('请导入 status show --json 的纯 JSON 输出')}
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||typeof obj.exists!=='boolean'||!Array.isArray(obj.problems)||obj.problems.length>100)throw Error('不是支持的上游开发状态格式');
 const out={exists:obj.exists,build:field(obj.build,100),updated:field(obj.updated,100),problems:obj.problems.map(p=>field(p)),groups:{}};
 for(const [group,keys] of Object.entries(groups)){
  const rows=obj[group];if(!Array.isArray(rows)||rows.length>200)throw Error(group+' 须为最多200条记录的数组');
  out.groups[group]=rows.map(r=>{if(!r||typeof r!=='object'||Array.isArray(r))throw Error(group+' 记录无效');return Object.fromEntries(keys.map(k=>[k,field(r[k])]))});
  const ids=out.groups[group].map(r=>r.id||r.event).filter(Boolean);if(group!=='decisions'&&new Set(ids).size!==ids.length)out.problems.push(group+' 存在重复标识');
 }
 const counts=Object.fromEntries([...states,'unknown'].map(k=>[k,0]));
 for(const r of out.groups.items){counts[states.includes(r.state)?r.state:'unknown']++}
 const regressions=out.groups.regressions.filter(r=>!r.fixed_in).length;
 const rechecks=out.groups.recheck.filter(r=>!out.build||r.last_build!==out.build||r.last_result!=='pass').length;
 const pending=out.groups.open_feedback.filter(r=>r.state!=='handled').length;
 const unsupported=out.groups.items.some(r=>!r.id||!r.text||!states.includes(r.state));
 const flags=[];
 if(!out.exists)flags.push('上游报告状态文件尚不存在');
 if(out.problems.length||unsupported)flags.push('状态格式或上游诊断存在问题');
 if(!out.groups.items.length)flags.push('没有需求验收记录');
 if(counts.partial+counts.todo+counts.broken+counts.regressed+counts.unknown)flags.push('存在未完成或异常需求');
 if(out.groups.items.some(r=>r.state==='done'&&(r.verified_by!=='playtester'||!r.evidence.trim())))flags.push('存在未提供独立试玩证据的完成声明');
 if(regressions)flags.push('存在未关闭回归');
 if(rechecks)flags.push('存在本轮未通过或未复查的项目');
 if(out.groups.known_issues.length)flags.push('存在已知问题');
 if(pending)flags.push('存在待处理或仅已回复的反馈');
 return {...out,counts,regressions,rechecks,pending,flags};
}
export function nativeReviewBrief({build,decision,feedback}){
 if(typeof build!=='string'||!build.trim()||build.length>100||typeof feedback!=='string'||!feedback.trim()||feedback.length>4000||!['revise','accept','question'].includes(decision))throw Error('请填写版本、反馈及明确处理方向');
 return ['GameAnything 本机试玩反馈','版本：'+build.trim(),'意见：'+({revise:'请求修改',accept:'用户表示接受本次表现（非独立测试证明）',question:'需要解释'}[decision]),'反馈正文：',feedback.trim(),'','请本机 agent 核对对应版本与实际证据；不得自动安装、启动游戏、调用付费模型或改写用户原话。'].join('\n');
}
