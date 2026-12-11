import {validateQuiz,mountQuiz,standaloneQuiz,sampleQuiz} from './gameanything-quiz.mjs';
const $=id=>document.getElementById(id),input=$('gaQuizInput'),status=$('gaQuizStatus'),preview=$('gaQuizPreview');
let revision=0;
function setInput(text){revision++;input.value=text;preview.replaceChildren();status.textContent='题库已更新，请验证后试玩。'}
function read(){if(input.value.length>400000)throw Error('题库文本超过限制');return validateQuiz(JSON.parse(input.value));}
function attempt(fn){try{fn(read());status.textContent='题库验证通过。'}catch(e){status.textContent='题库无效：'+e.message;}}
function save(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
input.addEventListener('input',()=>{revision++;preview.replaceChildren();status.textContent='题库已编辑，请重新验证。'});
$('gaQuizSample').addEventListener('click',()=>setInput(JSON.stringify(sampleQuiz,null,2)));
$('gaQuizFile').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const current=++revision;try{if(file.size>1200000)throw Error('文件超过 1.2 MB');const text=await file.text();if(current!==revision)return;if(text.length>400000)throw Error('题库文本超过限制');const quiz=validateQuiz(JSON.parse(text));setInput(JSON.stringify(quiz,null,2));}catch(err){if(current===revision)status.textContent='导入失败：'+err.message;}});
$('gaQuizPlay').addEventListener('click',()=>attempt(q=>mountQuiz(preview,q)));
$('gaQuizJson').addEventListener('click',()=>attempt(q=>save(JSON.stringify(q,null,2),'ruoshui-quiz.json','application/json')));
$('gaQuizHtml').addEventListener('click',()=>attempt(q=>save(standaloneQuiz(q),'ruoshui-quiz.html','text/html;charset=utf-8')));
setInput(JSON.stringify(sampleQuiz,null,2));
