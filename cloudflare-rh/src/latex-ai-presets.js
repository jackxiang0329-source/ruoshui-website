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

// Automation is scoped to a resolved publication task and the user's one-time consent.
// Manual mode, explicit requests for source-only output, and opt-outs keep their existing behavior.
export function resolvePublicationAutomation({selection,mode,prompt,enabled,oneClick=false,repair=false,compile=true}){
 if(!['auto','chat','publish'].includes(selection)||!['chat','publish'].includes(mode)||typeof prompt!=='string')throw Error('任务自动化参数无效。');
 if(mode!=='publish')return {oneClick:false,repair:false,automatic:false,sourceOnly:false,noCompile:false};
 const sourceOnly=/(?:只|仅)(?:需|需要|要|输出|生成|提供)?\s*(?:latex|tex|源码|源代码|工程源码)|(?:不要|无需|不用|不必|禁止|别|暂不|先不)\s*(?:自动|直接|立即)?\s*(?:编译|应用|替换|生成\s*pdf)|(?:先|需要|要求)\s*(?:人工|手动|我来)?\s*(?:确认|审核|审阅|预览)\s*(?:候选|工程|源码|再编译)|(?:source only|do not compile|don't compile|no compilation)/i.test(prompt);
 const noCompile=/(?:只|仅)(?:需|需要|要|输出|生成|提供)?\s*(?:latex|tex|源码|源代码|工程源码)|(?:不要|无需|不用|不必|禁止|别|暂不|先不)\s*(?:自动|直接|立即)?\s*(?:编译|生成\s*pdf)|(?:source only|do not compile|don't compile|no compilation)/i.test(prompt);
 const noRepair=/(?:不要|无需|不用|不必|禁止|别|不需要)\s*(?:自动)?\s*(?:纠错|修复|改稿)|(?:do not|don't)\s+(?:repair|fix)/i.test(prompt);
 const automatic=selection==='auto'&&enabled===true&&compile===true&&!sourceOnly;
 return {oneClick:!sourceOnly&&(oneClick===true||automatic),repair:!sourceOnly&&!noRepair&&(repair===true||automatic),automatic,sourceOnly,noCompile};
}
