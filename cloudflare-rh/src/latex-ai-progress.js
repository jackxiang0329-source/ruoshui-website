// Session-only progress from actual execution boundaries, not model-generated percentages.
const stages=['prepare','extract','compute','generate','preflight','apply','compile','audit','deliver'];
export const TASK_LABELS=Object.freeze({prepare:'任务准备',extract:'资料识别',compute:'独立计算',generate:'内容与工程生成',preflight:'工程预检',apply:'确认与应用',compile:'编译及纠错',audit:'PDF 质检',deliver:'成果交付'});
export function createTaskProgress(mode){
 if(!['chat','publish'].includes(mode))throw Error('任务模式无效。');
 const names=mode==='chat'?stages.slice(0,4):stages;
 return {mode,status:'running',stage:'prepare',rows:names.map((id,i)=>({id,status:i===0?'running':'pending',note:''}))};
}
export function advanceTask(state,id,note=''){
 if(!state||!['running','waiting'].includes(state.status))return state;
 const i=state.rows.findIndex(r=>r.id===id),j=state.rows.findIndex(r=>r.id===state.stage);
 if(i<j||i<0)throw Error('任务阶段不可倒退。');
 return {...state,status:'running',stage:id,rows:state.rows.map((r,k)=>k===i?{...r,status:'running',note}:k===j&&i>j?{...r,status:r.status==='waiting'?'done':r.status==='running'?'done':r.status}:k>j&&k<i&&r.status==='pending'?{...r,status:'skipped'}:r)};
}
export function markTask(state,status,note=''){
 if(!state||!['running','waiting'].includes(state.status))return state;
 if(!['waiting','done','review','failed','cancelled'].includes(status))throw Error('任务状态无效。');
 return {...state,status,rows:state.rows.map(r=>r.id===state.stage?{...r,status,note}:r)};
}
