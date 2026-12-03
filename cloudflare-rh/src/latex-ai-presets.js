// Presets change only explicit task options. Never read or persist credentials.
export function taskPreset(id){
 const base={aiMode:'auto',aiStyle:'auto',aiUseCurrent:false,aiUseLog:false,aiAutoCompile:true,aiAutoRepair:false,aiAutoVisualReview:false,aiOneClick:false,aiStagedBook:false,aiBookPersist:false};
 switch(id){
  case 'auto':return base;
  case 'chat':return {...base,aiMode:'chat'};
  case 'pdf':return {...base,aiMode:'publish',aiOneClick:true,aiAutoRepair:true};
  case 'book':return {...base,aiMode:'publish',aiStyle:'book',aiStagedBook:true};
  case 'revise':return {...base,aiMode:'publish',aiUseCurrent:true};
  default:throw Error('未知任务快捷方式。');
 }
}
export function describeTaskOptions(o){
 const items=[{auto:'自动判断',chat:'对话问答',publish:'专业出版'}[o.aiMode]||'自定义'];
 if(o.aiUseCurrent)items.push('发送当前工程文本');
 if(o.aiUseLog)items.push('发送日志');
 if(o.aiStagedBook)items.push('分章生成');
 if(o.aiBookPersist&&o.aiStagedBook)items.push('本机保存章节');
 if(o.aiMode!=='chat'){
  items.push(o.aiOneClick?'授权后自动替换工程':'候选需确认');
  if(o.aiAutoRepair)items.push('最多2轮付费修复');
  if(o.aiAutoVisualReview)items.push('额外视觉抽查');
 }
 if(o.aiVisionHelper)items.push('独立视觉服务');
 if(o.aiSymbolicAuto||o.aiScientificAuto)items.push('私有计算服务');
 if(o.aiExactInclude||o.aiExperimentInclude)items.push('附加手动计算记录');
 return items.join(' · ');
}
