export function validateQuiz(raw){
 if(!raw||typeof raw!=='object'||raw.version!==1||!Array.isArray(raw.questions)||raw.questions.length<1||raw.questions.length>50)throw Error('需要 1—50 道题，版本为 1');
 const str=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.length>max)throw Error('文本为空或超长');return s.trim()};
 return {version:1,title:str(raw.title,100),questions:raw.questions.map(q=>{
  if(!q||!Array.isArray(q.choices)||q.choices.length<2||q.choices.length>6||!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.choices.length)throw Error('选项或正确答案索引无效');
  const choices=q.choices.map(x=>str(x,300));if(new Set(choices).size!==choices.length)throw Error('选项重复');
  return {prompt:str(q.prompt,500),choices,answer:q.answer,explanation:str(q.explanation,1000)};
 })};
}

export function mountQuiz(root,quiz){
 const doc=root.ownerDocument;let index=0,score=0,locked=false;
 const add=(tag,label,parent=root)=>{const el=doc.createElement(tag);el.textContent=label;parent.append(el);return el};
 function render(){
  root.replaceChildren();add('h2',quiz.title);
  if(index===quiz.questions.length){add('p','闯关结束：'+score+' / '+quiz.questions.length);const restart=add('button','再玩一次');restart.type='button';restart.onclick=()=>{index=0;score=0;locked=false;render()};restart.focus();return}
  locked=false;const q=quiz.questions[index];add('p','第 '+(index+1)+' / '+quiz.questions.length+' 关 · 得分 '+score);
  const heading=add('h3',q.prompt);heading.tabIndex=-1;
  const group=add('div','');group.setAttribute('role','group');group.setAttribute('aria-label','选择答案');
  const feedback=doc.createElement('p');feedback.setAttribute('role','status');
  const next=doc.createElement('button');next.type='button';next.textContent=index===quiz.questions.length-1?'查看成绩':'下一关';next.disabled=true;
  const buttons=q.choices.map((choice,i)=>{const b=add('button',choice,group);b.type='button';b.style.cssText='display:block;width:100%;text-align:left;margin:8px 0;padding:12px;white-space:normal;overflow-wrap:anywhere';b.onclick=()=>{if(locked)return;locked=true;if(i===q.answer)score++;for(const x of buttons)x.disabled=true;feedback.textContent=(i===q.answer?'正确！':'正确答案：'+q.choices[q.answer]+'。')+' '+q.explanation;next.disabled=false;next.focus()};return b});
  root.append(feedback,next);next.onclick=()=>{if(!locked)return;index++;render()};heading.focus();
 }
 render();
}

export function standaloneQuiz(raw){
 const quiz=validateQuiz(raw);
 const data=JSON.stringify(quiz).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; form-action \'none\'; base-uri \'none\'"><title>弱水百宝箱 · 离线闯关</title><style>body{font:18px/1.6 system-ui;max-width:700px;margin:auto;padding:20px}button{font:inherit;padding:10px;cursor:pointer}button:disabled{cursor:default}h2,h3,p{overflow-wrap:anywhere}</style><main id="game"></main><script>('+mountQuiz.toString()+')(document.getElementById("game"),'+data+');</script></html>';
}
export const sampleQuiz={
  "version": 1,
  "title": "数学闯关",
  "questions": [
    {
      "prompt": "若 x²=9，则实数解共有几个？",
      "choices": [
        "1",
        "2",
        "3"
      ],
      "answer": 1,
      "explanation": "x=3 或 x=-3。"
    },
    {
      "prompt": "等差数列 2,5,8 的下一项？",
      "choices": [
        "10",
        "11",
        "12"
      ],
      "answer": 1,
      "explanation": "公差为 3。"
    },
    {
      "prompt": "单位圆的面积为？",
      "choices": [
        "π",
        "2π",
        "1"
      ],
      "answer": 0,
      "explanation": "面积等于 πr²，半径为 1。"
    }
  ]
};
