import {TOOLS,execute} from './toolbox-core.js';
const image=(id,title,...fields)=>({id,category:'image',title,inputs:[{label:'图片（静态输出，GIF仅首帧）',type:'file',value:''},...fields.map(([label,value])=>({label,value,type:'text'}))]});
const IMAGE_TOOLS=[
 image('image-format','图片格式转换',['输出 png/jpeg/webp','png']),
 image('image-compress','图片质量压缩',['输出 jpeg/webp','jpeg'],['质量 0.05–1','0.7']),
 image('image-resize','图片尺寸调整',['宽 px','800'],['高 px','600']),
 image('image-grayscale','图片灰度化'),
 image('image-pixelate','图片像素化',['像素块','12']),
 image('image-rotate','图片旋转',['顺时针角度','90']),
 image('image-flip','图片翻转',['horizontal / vertical','horizontal']),
 image('image-crop','图片裁剪',['左','0'],['上','0'],['宽','100'],['高','100']),
 image('image-grid','九宫格切图')
];
const ALL_TOOLS=[...TOOLS,...IMAGE_TOOLS];
const $=id=>document.getElementById(id),node=(tag,t)=>{const el=document.createElement(tag);if(t!==undefined)el.textContent=t;return el};
const labels={data:'数据换算',text:'文本',develop:'开发',life:'生活',education:'教育',image:'图片'};
let active=null,inputs=[],generation=0,urls=[];
function clearFiles(){for(const url of urls)URL.revokeObjectURL(url);urls=[];$('files').replaceChildren()}
window.addEventListener('pagehide',clearFiles);
function list(){const q=$('query').value.trim().toLowerCase(),cat=$('category').value;const rows=ALL_TOOLS.filter(t=>(!cat||t.category===cat)&&(!q||(t.title+' '+t.id).toLowerCase().includes(q)));$('catalog').replaceChildren(...rows.map(t=>{const b=node('button',t.title);b.type='button';b.onclick=()=>select(t);return b}));$('count').textContent=rows.length+' 项本地工具'}
function select(tool){generation++;clearFiles();active=tool;inputs=[];$('title').textContent=tool.title;$('fields').replaceChildren();$('result').textContent='';$('status').textContent='';$('run').disabled=false;$('copy').disabled=true;$('download').disabled=true;for(const field of tool.inputs){const label=node('label',field.label),input=node(field.type==='textarea'?'textarea':'input');if(input.tagName==='INPUT')input.type=field.type;if(field.type==='file')input.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp';else input.value=field.value;input.maxLength=200000;input.oninput=()=>{generation++;clearFiles();$('result').textContent='';$('status').textContent='';$('copy').disabled=true;$('download').disabled=true;$('run').disabled=false};label.append(input);$('fields').append(label);inputs.push(input)}$('workbench').hidden=false;const u=new URL(location.href);u.searchParams.set('tool',tool.id);history.replaceState(null,'',u)}
$('query').oninput=list;$('category').onchange=list;
for(const [value,label] of Object.entries(labels)){const o=node('option',label);o.value=value;$('category').append(o)}
$('run').onclick=async()=>{if(!active)return;const g=++generation,id=active.id;$('run').disabled=true;$('copy').disabled=true;$('download').disabled=true;$('result').textContent='';try{clearFiles();if(active.category==='image'){
 const {processImage}=await import('./toolbox-image.js');
 if(g!==generation)return;
 const output=await processImage(id,inputs.map(i=>i.type==='file'?i.files[0]:i.value));
 if(g!==generation)return;
 for(const item of output){const url=URL.createObjectURL(item.blob);urls.push(url);const a=node('a',item.name+' · '+item.blob.size+' 字节');a.href=url;a.download=item.name;const preview=node('img');preview.src=url;preview.alt=item.name;const p=node('p');p.append(preview,a);$('files').append(p)}
 $('status').textContent='完成（本机图像处理）';return;
}
const result=await execute(id,inputs.map(i=>i.value));if(g!==generation)return;$('result').textContent=result;$('status').textContent='完成（本机计算）';$('copy').disabled=false;$('download').disabled=false}catch(e){if(g===generation)$('status').textContent=String(e.message||e).slice(0,300)}finally{if(g===generation)$('run').disabled=false}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('result').textContent);$('status').textContent='已复制'}catch{$('status').textContent='剪贴板不可用，请手动选中结果复制'}};
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([$('result').textContent],{type:'text/plain;charset=utf-8'})),a=node('a');a.href=url;a.download=active.id+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
list();const selected=ALL_TOOLS.find(t=>t.id===new URL(location.href).searchParams.get('tool'));if(selected)select(selected);
