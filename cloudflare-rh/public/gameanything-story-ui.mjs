import {validateStory,storyStats,mountStory,standaloneStory,sampleStory} from './gameanything-story.mjs';
const $=id=>document.getElementById(id),input=$('gaStoryInput'),status=$('gaStoryStatus'),preview=$('gaStoryPreview');
let revision=0;
function edit(text){revision++;input.value=text;preview.replaceChildren();status.textContent='剧情已更新，请验证。'}
function read(){if(input.value.length>400000)throw Error('文本超过限制');return validateStory(JSON.parse(input.value))}
function run(fn){try{const story=read(),s=storyStats(story);fn(story);status.textContent='验证通过：'+s.scenes+' 幕，'+s.endings+' 个结局，路径长度 '+s.min+'—'+s.max+' 幕。'}catch(e){status.textContent='验证失败：'+e.message}}
function save(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
input.addEventListener('input',()=>edit(input.value));
$('gaStorySample').onclick=()=>edit(JSON.stringify(sampleStory,null,2));
$('gaStoryFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const current=++revision;try{if(f.size>1200000)throw Error('文件超过 1.2 MB');const text=await f.text();if(current!==revision)return;if(text.length>400000)throw Error('文本超过限制');edit(JSON.stringify(validateStory(JSON.parse(text)),null,2))}catch(err){if(current===revision)status.textContent='导入失败：'+err.message}};
$('gaStoryPlay').onclick=()=>run(s=>mountStory(preview,s));
$('gaStoryJson').onclick=()=>run(s=>save(JSON.stringify(s,null,2),'ruoshui-story.json','application/json'));
$('gaStoryHtml').onclick=()=>run(s=>save(standaloneStory(s),'ruoshui-story.html','text/html;charset=utf-8'));
edit(JSON.stringify(sampleStory,null,2));
